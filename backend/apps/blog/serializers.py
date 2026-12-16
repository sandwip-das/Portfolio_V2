"""Serializers for Standalone Blog CMS and Hybrid SSR Preview / Authenticated Reading."""

from rest_framework import serializers

from apps.common.sanitizers import sanitize_plain_text

from .models import (
    BlogBookmark,
    BlogCategory,
    BlogComment,
    BlogCommentReaction,
    BlogPost,
    BlogPostImage,
    BlogPostReference,
    BlogReaction,
    BlogSiteSettings,
    BlogTag,
)


class BlogSiteSettingsPublicSerializer(serializers.ModelSerializer):
    class Meta:
        model = BlogSiteSettings
        exclude = ('id', 'updated_at', 'updated_by')


class BlogCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = BlogCategory
        fields = ['id', 'name', 'slug', 'description', 'badge_color', 'display_order']


class BlogTagSerializer(serializers.ModelSerializer):
    class Meta:
        model = BlogTag
        fields = ['id', 'name', 'slug']


class BlogPostImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = BlogPostImage
        fields = [
            'id',
            'image',
            'caption',
            'alt_text',
            'insert_after_paragraph',
            'position_alignment',
            'display_size',
            'rounded_corners',
            'display_order',
        ]


class BlogPostReferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = BlogPostReference
        fields = [
            'id',
            'title',
            'url',
            'reference_type',
            'note',
            'display_order',
        ]


class BlogCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    like_count = serializers.SerializerMethodField()
    dislike_count = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()
    user_reaction = serializers.SerializerMethodField()

    class Meta:
        model = BlogComment
        fields = [
            'id',
            'post',
            'parent',
            'author_name',
            'content',
            'is_edited',
            'is_owner',
            'user_reaction',
            'created_at',
            'updated_at',
            'like_count',
            'dislike_count',
        ]
        read_only_fields = ['id', 'post', 'author_name', 'is_edited', 'is_owner', 'user_reaction', 'created_at', 'updated_at']

    def get_author_name(self, obj):
        full = f'{obj.user.first_name} {obj.user.last_name}'.strip()
        return full or obj.user.username

    def get_is_owner(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        return obj.user_id == request.user.pk or request.user.is_superuser

    def get_user_reaction(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return None
        rxn = next((r for r in obj.reactions.all() if r.user_id == request.user.pk), None)
        return rxn.reaction_type if rxn else None

    def get_like_count(self, obj):
        return obj.reactions.filter(reaction_type=BlogCommentReaction.ReactionType.LIKE).count()

    def get_dislike_count(self, obj):
        return obj.reactions.filter(reaction_type=BlogCommentReaction.ReactionType.DISLIKE).count()

    def validate_content(self, value):
        cleaned = sanitize_plain_text(value)
        if not cleaned:
            raise serializers.ValidationError('Comment content cannot be empty.')
        return cleaned


class BlogPostSummarySerializer(serializers.ModelSerializer):
    category = BlogCategorySerializer(read_only=True)
    tags = BlogTagSerializer(many=True, read_only=True)
    author_name = serializers.SerializerMethodField()
    like_count = serializers.SerializerMethodField()
    comment_count = serializers.SerializerMethodField()
    view_count = serializers.SerializerMethodField()
    is_bookmarked = serializers.SerializerMethodField()

    class Meta:
        model = BlogPost
        fields = [
            'id',
            'title',
            'slug',
            'cover_image',
            'excerpt',
            'category',
            'tags',
            'author_name',
            'reading_time_minutes',
            'is_featured_on_home',
            'seo_meta_description',
            'published_at',
            'like_count',
            'comment_count',
            'view_count',
            'is_bookmarked',
        ]

    def get_author_name(self, obj):
        full = f'{obj.author.first_name} {obj.author.last_name}'.strip()
        return full or obj.author.username

    def get_like_count(self, obj):
        return obj.reactions.filter(reaction_type=BlogReaction.ReactionType.LIKE).count()

    def get_comment_count(self, obj):
        return obj.comments.count()

    def get_view_count(self, obj):
        return obj.view_tracks.count()

    def get_is_bookmarked(self, obj):
        request = self.context.get('request')
        if not request or not request.user.is_authenticated:
            return False
        bookmarked_ids = self.context.get('bookmarked_ids')
        if bookmarked_ids is not None:
            return obj.pk in bookmarked_ids
        return obj.bookmarks.filter(user=request.user).exists()


class BlogPostDetailSerializer(BlogPostSummarySerializer):
    positioned_images = BlogPostImageSerializer(many=True, read_only=True)
    references = BlogPostReferenceSerializer(many=True, read_only=True)

    class Meta(BlogPostSummarySerializer.Meta):
        fields = BlogPostSummarySerializer.Meta.fields + [
            'content',
            'acknowledgement_note',
            'reading_width',
            'line_height_preset',
            'paragraph_spacing',
            'target_lines_per_paragraph',
            'enable_drop_cap',
            'show_table_of_contents',
            'positioned_images',
            'references',
        ]
