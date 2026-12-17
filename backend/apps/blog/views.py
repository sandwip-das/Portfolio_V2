"""
Standalone Blog REST endpoints:
- Hybrid SSR preview (title, cover, metadata, first 1-2 paragraphs) for unauthenticated SEO crawlers
- Email-gated full editorial reader, positioned images, nested comments, reactions, bookmarks, and view tracking
"""

from django.core.cache import cache
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, Max, Q
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.pagination import StandardResultsSetPagination
from apps.common.permissions import IsBlogPortalUser, is_blog_only_token
from apps.common.throttles import AuthenticatedActionThrottle
from apps.common.validators import validate_image_file
from apps.core.models import UserProfile
from apps.core.serializers import UserProfileSerializer

from .models import (
    BlogBookmark,
    BlogCategory,
    BlogComment,
    BlogCommentReaction,
    BlogPost,
    BlogReaction,
    BlogSiteSettings,
    BlogTag,
    BlogViewTrack,
)
from .serializers import (
    BlogCategorySerializer,
    BlogCommentSerializer,
    BlogPostDetailSerializer,
    BlogPostSummarySerializer,
    BlogSiteSettingsPublicSerializer,
    BlogTagSerializer,
)


def _client_ip(request):
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


def _blog_summary_context(request) -> dict:
    ctx = {'request': request}
    if request.user.is_authenticated:
        ctx['bookmarked_ids'] = set(
            BlogBookmark.objects.filter(user=request.user).values_list('post_id', flat=True)
        )
    return ctx


class BlogBootstrapView(APIView):
    """Returns dynamic BlogSiteSettings, categories, tags, and featured article previews."""

    permission_classes = [AllowAny]

    def get(self, request):
        site_settings = BlogSiteSettings.get_solo()
        categories = BlogCategory.objects.filter(is_active=True).order_by('display_order', 'name')
        tags = BlogTag.objects.order_by('name')[:40]
        featured_posts = (
            BlogPost.objects.filter(status=BlogPost.Status.PUBLISHED)
            .select_related('category', 'author')
            .prefetch_related('tags', 'reactions', 'comments', 'view_tracks')
            .order_by('-is_featured_on_home', '-published_at')[:6]
        )
        ctx = _blog_summary_context(request)

        return Response(
            {
                'site_settings': BlogSiteSettingsPublicSerializer(site_settings, context={'request': request}).data,
                'categories': BlogCategorySerializer(categories, many=True).data,
                'tags': BlogTagSerializer(tags, many=True).data,
                'featured_posts': BlogPostSummarySerializer(featured_posts, many=True, context=ctx).data,
            },
            status=status.HTTP_200_OK,
        )


class BlogPostListView(APIView):
    """Searchable, sortable, and paginated list of published blog posts respecting posts_per_page."""

    permission_classes = [AllowAny]

    def get(self, request):
        site_settings = BlogSiteSettings.get_solo()
        qs = (
            BlogPost.objects.filter(status=BlogPost.Status.PUBLISHED)
            .select_related('category', 'author')
            .prefetch_related('tags', 'reactions', 'comments', 'view_tracks')
        )

        q = request.query_params.get('q', '').strip()
        if q:
            qs = qs.filter(Q(title__icontains=q) | Q(excerpt__icontains=q) | Q(tags__name__icontains=q)).distinct()

        category_slug = request.query_params.get('category', '').strip()
        if category_slug:
            qs = qs.filter(category__slug=category_slug)

        tag_slug = request.query_params.get('tag', '').strip()
        if tag_slug:
            qs = qs.filter(tags__slug=tag_slug)

        sort = request.query_params.get('sort', 'latest').strip().lower()
        if sort == 'popular':
            qs = qs.annotate(
                likes_total=Count('reactions', filter=Q(reactions__reaction_type=BlogReaction.ReactionType.LIKE), distinct=True),
                views_total=Count('view_tracks', distinct=True),
            ).order_by('-likes_total', '-views_total', '-published_at')
        elif sort == 'most_commented':
            qs = qs.annotate(comments_total=Count('comments', distinct=True)).order_by('-comments_total', '-published_at')
        else:
            qs = qs.order_by('-published_at', '-created_at')

        paginator = StandardResultsSetPagination()
        paginator.page_size = max(1, min(int(site_settings.posts_per_page or 9), 50))
        page = paginator.paginate_queryset(qs, request)
        serializer = BlogPostSummarySerializer(page, many=True, context=_blog_summary_context(request))
        return paginator.get_paginated_response(serializer.data)


class BlogPostDetailView(APIView):
    """
    Hybrid SSR + Email Gate endpoint:
    - Guests see SEO metadata, title, cover, and opening 1-2 paragraphs when gated.
    - Authenticated users receive full article content, positioned images, comments, reactions, and bookmark state.
    """

    permission_classes = [AllowAny]

    def get(self, request, slug: str):
        post = (
            BlogPost.objects.filter(slug=slug, status=BlogPost.Status.PUBLISHED)
            .select_related('category', 'author')
            .prefetch_related('tags', 'positioned_images', 'references', 'reactions', 'comments')
            .first()
        )
        if not post:
            return Response({'detail': 'Article not found.'}, status=status.HTTP_404_NOT_FOUND)

        site_settings = BlogSiteSettings.get_solo()
        is_blog_user = bool(
            request.user.is_authenticated
            and (request.user.is_superuser or getattr(request.user, 'has_blog_access', False))
        )
        is_gated = (site_settings.require_login_for_access or site_settings.require_login_for_full_article) and not is_blog_user

        client_ip = _client_ip(request)
        viewer_key = f'blog_view:{post.pk}:{request.user.pk if request.user.is_authenticated else client_ip}'
        if not cache.get(viewer_key):
            BlogViewTrack.objects.create(
                post=post,
                user=request.user if request.user.is_authenticated else None,
                ip_address=client_ip,
                user_agent=request.META.get('HTTP_USER_AGENT', '')[:512],
                browsing_source=request.META.get('HTTP_REFERER', '')[:512],
            )
            cache.set(viewer_key, 1, timeout=10)

        if is_gated:
            summary = BlogPostSummarySerializer(post, context=_blog_summary_context(request)).data
            summary.update({
                'is_gated': True,
                'preview_paragraphs': post.get_preview_paragraphs(limit=2),
                'auth_gate_heading': site_settings.auth_gate_heading,
                'auth_gate_message': site_settings.auth_gate_message,
            })
            return Response(summary, status=status.HTTP_200_OK)

        detail = BlogPostDetailSerializer(post, context=_blog_summary_context(request)).data
        detail['is_gated'] = False
        detail['dislike_count'] = post.reactions.filter(reaction_type=BlogReaction.ReactionType.DISLIKE).count()

        user_reaction = None
        is_bookmarked = False
        if is_blog_user:
            rxn = BlogReaction.objects.filter(post=post, user=request.user).first()
            user_reaction = rxn.reaction_type if rxn else None
            is_bookmarked = BlogBookmark.objects.filter(post=post, user=request.user).exists()

        detail['user_reaction'] = user_reaction
        detail['is_bookmarked'] = is_bookmarked
        detail['can_print_pdf'] = bool(
            request.user.is_authenticated
            and request.user.is_active
            and request.user.is_superuser
            and not is_blog_only_token(request)
        )
        comments = post.comments.select_related('user').prefetch_related('reactions').order_by('created_at')
        detail['comments'] = BlogCommentSerializer(comments, many=True, context={'request': request}).data

        related_qs = (
            BlogPost.objects.filter(status=BlogPost.Status.PUBLISHED)
            .exclude(pk=post.pk)
            .filter(Q(category=post.category) | Q(tags__in=post.tags.all()))
            .distinct()
            .select_related('category', 'author')
            .prefetch_related('tags', 'reactions', 'comments', 'view_tracks')
            .order_by('-published_at')[:3]
        )
        detail['related_posts'] = BlogPostSummarySerializer(
            related_qs, many=True, context=_blog_summary_context(request)
        ).data
        return Response(detail, status=status.HTTP_200_OK)


class BlogReactionToggleView(APIView):
    """Toggle like/dislike reaction on an article."""

    permission_classes = [IsBlogPortalUser]
    throttle_classes = [AuthenticatedActionThrottle]

    def post(self, request, slug: str):
        post = BlogPost.objects.filter(slug=slug, status=BlogPost.Status.PUBLISHED).first()
        if not post:
            return Response({'detail': 'Article not found.'}, status=status.HTTP_404_NOT_FOUND)
        reaction_type = request.data.get('reaction_type')
        if reaction_type not in (BlogReaction.ReactionType.LIKE, BlogReaction.ReactionType.DISLIKE):
            return Response({'detail': 'Invalid reaction_type.'}, status=status.HTTP_400_BAD_REQUEST)

        existing = BlogReaction.objects.filter(post=post, user=request.user).first()
        if existing and existing.reaction_type == reaction_type:
            existing.delete()
            current = None
        elif existing:
            existing.reaction_type = reaction_type
            existing.save(update_fields=['reaction_type'])
            current = reaction_type
        else:
            BlogReaction.objects.create(post=post, user=request.user, reaction_type=reaction_type)
            current = reaction_type

        return Response(
            {
                'user_reaction': current,
                'like_count': post.reactions.filter(reaction_type=BlogReaction.ReactionType.LIKE).count(),
                'dislike_count': post.reactions.filter(reaction_type=BlogReaction.ReactionType.DISLIKE).count(),
            },
            status=status.HTTP_200_OK,
        )


class BlogBookmarkToggleView(APIView):
    """Toggle article bookmark for the signed-in reader."""

    permission_classes = [IsBlogPortalUser]

    def post(self, request, slug: str):
        post = BlogPost.objects.filter(slug=slug, status=BlogPost.Status.PUBLISHED).first()
        if not post:
            return Response({'detail': 'Article not found.'}, status=status.HTTP_404_NOT_FOUND)
        bookmark = BlogBookmark.objects.filter(post=post, user=request.user).first()
        if bookmark:
            bookmark.delete()
            return Response({'is_bookmarked': False}, status=status.HTTP_200_OK)
        BlogBookmark.objects.create(post=post, user=request.user)
        return Response({'is_bookmarked': True}, status=status.HTTP_201_CREATED)


class BlogBookmarkListView(APIView):
    """List saved blog posts belonging exclusively to request.user."""

    permission_classes = [IsBlogPortalUser]

    def get(self, request):
        bookmarks = (
            BlogBookmark.objects.filter(user=request.user)
            .select_related('post__category', 'post__author')
            .prefetch_related('post__tags', 'post__reactions', 'post__comments', 'post__view_tracks')
            .order_by('-created_at')
        )
        posts = [b.post for b in bookmarks if b.post.status == BlogPost.Status.PUBLISHED]
        return Response(
            BlogPostSummarySerializer(posts, many=True, context=_blog_summary_context(request)).data,
            status=status.HTTP_200_OK,
        )


class BlogCommentCreateView(APIView):
    """Post a top-level comment or nested reply on a published article."""

    permission_classes = [IsBlogPortalUser]
    throttle_classes = [AuthenticatedActionThrottle]

    def post(self, request, slug: str):
        post = BlogPost.objects.filter(slug=slug, status=BlogPost.Status.PUBLISHED).first()
        if not post:
            return Response({'detail': 'Article not found.'}, status=status.HTTP_404_NOT_FOUND)

        parent = None
        parent_id = request.data.get('parent')
        if parent_id:
            parent = BlogComment.objects.filter(pk=parent_id, post=post).first()
            if not parent:
                return Response({'detail': 'Parent comment not found on this article.'}, status=status.HTTP_400_BAD_REQUEST)

        serializer = BlogCommentSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        comment = serializer.save(post=post, user=request.user, parent=parent)
        return Response(BlogCommentSerializer(comment, context={'request': request}).data, status=status.HTTP_201_CREATED)


class BlogCommentDetailView(APIView):
    """Edit or delete a user's own blog comment (IDOR-safe)."""

    permission_classes = [IsBlogPortalUser]

    def patch(self, request, comment_id: int):
        comment = BlogComment.objects.filter(pk=comment_id).first()
        if not comment:
            return Response({'detail': 'Comment not found.'}, status=status.HTTP_404_NOT_FOUND)
        if comment.user_id != request.user.pk and not request.user.is_superuser:
            return Response({'detail': 'You can only edit your own comments.'}, status=status.HTTP_403_FORBIDDEN)
        serializer = BlogCommentSerializer(comment, data=request.data, partial=True, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save(is_edited=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def delete(self, request, comment_id: int):
        comment = BlogComment.objects.filter(pk=comment_id).first()
        if not comment:
            return Response({'detail': 'Comment not found.'}, status=status.HTTP_404_NOT_FOUND)
        if comment.user_id != request.user.pk and not request.user.is_superuser:
            return Response({'detail': 'You can only delete your own comments.'}, status=status.HTTP_403_FORBIDDEN)
        comment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BlogCommentReactionToggleView(APIView):
    """Toggle like/dislike on a blog comment."""

    permission_classes = [IsBlogPortalUser]

    def post(self, request, comment_id: int):
        comment = BlogComment.objects.filter(pk=comment_id).first()
        if not comment:
            return Response({'detail': 'Comment not found.'}, status=status.HTTP_404_NOT_FOUND)
        reaction_type = request.data.get('reaction_type')
        if reaction_type not in (BlogCommentReaction.ReactionType.LIKE, BlogCommentReaction.ReactionType.DISLIKE):
            return Response({'detail': 'Invalid reaction_type.'}, status=status.HTTP_400_BAD_REQUEST)

        existing = BlogCommentReaction.objects.filter(comment=comment, user=request.user).first()
        if existing and existing.reaction_type == reaction_type:
            existing.delete()
            current = None
        elif existing:
            existing.reaction_type = reaction_type
            existing.save(update_fields=['reaction_type'])
            current = reaction_type
        else:
            BlogCommentReaction.objects.create(comment=comment, user=request.user, reaction_type=reaction_type)
            current = reaction_type

        return Response(
            {
                'user_reaction': current,
                'like_count': comment.reactions.filter(reaction_type=BlogCommentReaction.ReactionType.LIKE).count(),
                'dislike_count': comment.reactions.filter(reaction_type=BlogCommentReaction.ReactionType.DISLIKE).count(),
            },
            status=status.HTTP_200_OK,
        )


def _can_edit_blog_profile(request) -> bool:
    """Allow profile edits for full credential sessions or pure passwordless blog readers."""
    user = request.user
    if not is_blog_only_token(request):
        return True
    is_protected = (
        user.is_superuser
        or user.is_staff
        or getattr(user, 'has_lms_access', False)
        or user.has_usable_password()
    )
    return not is_protected


class BlogReaderProfileView(APIView):
    """
    Blog Reader Profile endpoint:
    - Name/Username & Email are strictly read-only.
    - Editable basic details: profile_picture, profession, location, interest_field, bio.
    - Returns reader stats, bookmarked articles, liked/interested articles, and reading history.
    """

    permission_classes = [IsBlogPortalUser]

    def _serialize_payload(self, request) -> dict:
        user = request.user
        can_edit = _can_edit_blog_profile(request)
        profile_data = None
        if can_edit:
            profile_obj, _ = UserProfile.objects.get_or_create(user=user)
            profile_data = UserProfileSerializer(profile_obj, context={'request': request}).data

        ctx = _blog_summary_context(request)

        bookmarks_qs = (
            BlogBookmark.objects.filter(user=user, post__status=BlogPost.Status.PUBLISHED)
            .select_related('post__category', 'post__author')
            .prefetch_related('post__tags', 'post__reactions', 'post__comments', 'post__view_tracks')
            .order_by('-created_at')
        )
        bookmarked_posts = [b.post for b in bookmarks_qs]

        likes_qs = (
            BlogReaction.objects.filter(
                user=user,
                reaction_type=BlogReaction.ReactionType.LIKE,
                post__status=BlogPost.Status.PUBLISHED,
            )
            .select_related('post__category', 'post__author')
            .prefetch_related('post__tags', 'post__reactions', 'post__comments', 'post__view_tracks')
            .order_by('-created_at')[:20]
        )
        liked_posts = [rxn.post for rxn in likes_qs]

        read_rows = list(
            BlogViewTrack.objects.filter(user=user, post__status=BlogPost.Status.PUBLISHED)
            .values('post_id')
            .annotate(last_read_at=Max('created_at'))
            .order_by('-last_read_at')[:20]
        )
        read_ids = [r['post_id'] for r in read_rows]
        posts_by_id = {
            p.pk: p
            for p in BlogPost.objects.filter(pk__in=read_ids, status=BlogPost.Status.PUBLISHED)
            .select_related('category', 'author')
            .prefetch_related('tags', 'reactions', 'comments', 'view_tracks')
        }
        read_history = [posts_by_id[pid] for pid in read_ids if pid in posts_by_id]

        articles_read_count = (
            BlogViewTrack.objects.filter(user=user, post__status=BlogPost.Status.PUBLISHED)
            .values('post_id')
            .distinct()
            .count()
        )
        bookmarks_count = BlogBookmark.objects.filter(user=user, post__status=BlogPost.Status.PUBLISHED).count()
        liked_count = BlogReaction.objects.filter(
            user=user,
            reaction_type=BlogReaction.ReactionType.LIKE,
            post__status=BlogPost.Status.PUBLISHED,
        ).count()
        comments_count = BlogComment.objects.filter(user=user, post__status=BlogPost.Status.PUBLISHED).count()

        display_name = f'{user.first_name} {user.last_name}'.strip() or user.username
        return {
            'id': user.pk,
            'username': user.username,
            'display_name': display_name,
            'email': user.email,
            'can_edit_profile': can_edit,
            'profile_edit_notice': (
                ''
                if can_edit
                else 'Sign in with your account password to view or update this registered account profile.'
            ),
            'profile': profile_data,
            'stats': {
                'articles_read_count': articles_read_count,
                'bookmarks_count': bookmarks_count,
                'liked_count': liked_count,
                'comments_count': comments_count,
            },
            'bookmarked_posts': BlogPostSummarySerializer(bookmarked_posts, many=True, context=ctx).data,
            'liked_posts': BlogPostSummarySerializer(liked_posts, many=True, context=ctx).data,
            'read_history': BlogPostSummarySerializer(read_history, many=True, context=ctx).data,
        }

    def get(self, request):
        return Response(self._serialize_payload(request), status=status.HTTP_200_OK)

    def patch(self, request):
        if not _can_edit_blog_profile(request):
            return Response(
                {'detail': 'Sign in with your account password to update this registered account profile.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        profile_obj, _ = UserProfile.objects.get_or_create(user=request.user)
        allowed_fields = ('profession', 'location', 'interest_field', 'bio')
        payload = {}
        for field in allowed_fields:
            if field in request.data:
                payload[field] = request.data.get(field)

        if 'profile_picture' in request.FILES:
            uploaded = request.FILES['profile_picture']
            try:
                validate_image_file(uploaded)
            except DjangoValidationError as exc:
                return Response({'profile_picture': exc.messages}, status=status.HTTP_400_BAD_REQUEST)
            payload['profile_picture'] = uploaded

        serializer = UserProfileSerializer(profile_obj, data=payload, partial=True, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(self._serialize_payload(request), status=status.HTTP_200_OK)
