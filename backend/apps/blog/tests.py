from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from .models import BlogCategory, BlogComment, BlogPost, BlogPostReference, BlogSiteSettings, BlogTag

User = get_user_model()


class BlogAPISecurityAndSSRTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.author = User.objects.create_superuser(
            username='blog_owner',
            email='owner@blog.test',
            password='StrongPassword123!',
        )
        self.reader = User.objects.create_user(
            username='reader1',
            email='reader1@blog.test',
            password='StrongPassword123!',
        )
        self.other_reader = User.objects.create_user(
            username='reader2',
            email='reader2@blog.test',
            password='StrongPassword123!',
        )
        self.settings = BlogSiteSettings.get_solo()
        self.cat = BlogCategory.objects.create(name='Physics', badge_color='#f97316')
        self.post = BlogPost.objects.create(
            author=self.author,
            category=self.cat,
            title='Schrodinger Equation Numerical Solver',
            excerpt='Solving 1D bound states in Python.',
            content=(
                '<p>First opening paragraph explaining finite differences.</p>'
                '<p>Second paragraph introducing SciPy eigenvalue solvers.</p>'
                '<p>Third full-gated paragraph with secret derivation details.</p>'
                '<script>alert("xss")</script>'
            ),
            status=BlogPost.Status.PUBLISHED,
        )

    def test_hybrid_ssr_preview_gates_full_body_for_guests(self):
        guest_resp = self.client.get(f'/api/v1/blog/posts/{self.post.slug}/')
        self.assertEqual(guest_resp.status_code, status.HTTP_200_OK)
        data = guest_resp.json()
        self.assertTrue(data['is_gated'])
        self.assertEqual(len(data['preview_paragraphs']), 2)
        self.assertNotIn('content', data)
        self.assertNotIn('Third full-gated paragraph', str(data))

    def test_authenticated_reader_gets_sanitized_article_reactions_and_idor_safe_comments(self):
        self.client.force_authenticate(user=self.reader)
        auth_resp = self.client.get(f'/api/v1/blog/posts/{self.post.slug}/')
        self.assertEqual(auth_resp.status_code, status.HTTP_200_OK)
        data = auth_resp.json()
        self.assertFalse(data['is_gated'])
        self.assertIn('Third full-gated paragraph', data['content'])
        self.assertNotIn('<script>', data['content'])

        # Reaction + Bookmark + Comment
        react = self.client.post(f'/api/v1/blog/posts/{self.post.slug}/react/', {'reaction_type': 'like'}, format='json')
        self.assertEqual(react.status_code, status.HTTP_200_OK)
        self.assertEqual(react.json()['like_count'], 1)

        cmt = self.client.post(f'/api/v1/blog/posts/{self.post.slug}/comments/', {'content': 'Great post!'}, format='json')
        self.assertEqual(cmt.status_code, status.HTTP_201_CREATED)
        cmt_id = cmt.json()['id']

        # Other user cannot delete or edit reader's comment (IDOR prevention)
        other_client = APIClient()
        other_client.force_authenticate(user=self.other_reader)
        forbidden = other_client.delete(f'/api/v1/blog/comments/{cmt_id}/')
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(BlogComment.objects.filter(pk=cmt_id).exists())

        # Nested multi-depth reply, reaction state, ownership flag, edit & bookmark list
        reply = other_client.post(
            f'/api/v1/blog/posts/{self.post.slug}/comments/',
            {'content': 'Nice point!', 'parent': cmt_id},
            format='json',
        )
        self.assertEqual(reply.status_code, status.HTTP_201_CREATED)
        reply_id = reply.json()['id']

        sub_reply = self.client.post(
            f'/api/v1/blog/posts/{self.post.slug}/comments/',
            {'content': 'Thanks!', 'parent': reply_id},
            format='json',
        )
        self.assertEqual(sub_reply.status_code, status.HTTP_201_CREATED)
        self.assertTrue(sub_reply.json()['is_owner'])

        cm_rxn = other_client.post(f'/api/v1/blog/comments/{cmt_id}/react/', {'reaction_type': 'like'}, format='json')
        self.assertEqual(cm_rxn.status_code, status.HTTP_200_OK)
        self.assertEqual(cm_rxn.json()['user_reaction'], 'like')

        # Second post -> tests posts_per_page pagination, sort=popular, and related_posts
        second_post = BlogPost.objects.create(
            author=self.author,
            category=self.cat,
            title='Matrix Exponentiation for Quantum Circuits',
            excerpt='Fast unitary evolution in Python.',
            content='<p>Second article intro paragraph.</p><p>Unitary solver benchmarks.</p>',
            status=BlogPost.Status.PUBLISHED,
        )
        self.settings.posts_per_page = 1
        self.settings.save()

        self.client.post(f'/api/v1/blog/posts/{self.post.slug}/bookmark/')
        paged = self.client.get('/api/v1/blog/posts/?sort=popular&page=1')
        self.assertEqual(paged.status_code, status.HTTP_200_OK)
        self.assertEqual(len(paged.json()['results']), 1)
        self.assertEqual(paged.json()['results'][0]['slug'], self.post.slug)
        self.assertTrue(paged.json()['results'][0]['is_bookmarked'])
        self.assertGreaterEqual(paged.json()['results'][0]['view_count'], 1)

        reader_detail = self.client.get(f'/api/v1/blog/posts/{self.post.slug}/').json()
        self.assertEqual(len(reader_detail['related_posts']), 1)
        self.assertEqual(reader_detail['related_posts'][0]['slug'], second_post.slug)
        root_cmt = next(c for c in reader_detail['comments'] if c['id'] == cmt_id)
        other_cmt = next(c for c in reader_detail['comments'] if c['id'] == reply_id)
        self.assertTrue(root_cmt['is_owner'])
        self.assertFalse(other_cmt['is_owner'])

        # Admin notification KPI exposes Blog reader views and counts
        admin_client = APIClient()
        admin_client.force_authenticate(user=self.author)
        from django.conf import settings as dj_settings

        kpi = admin_client.get(f'/{dj_settings.CUSTOM_ADMIN_API_PREFIX}notifications/').json()
        self.assertGreaterEqual(kpi['total_blog_views'], 1)
        self.assertEqual(kpi['published_blog_posts'], 2)
        self.assertEqual(kpi['total_blog_comments'], 3)

    def test_blog_studio_defaults_tags_and_references_footer(self):
        from django.conf import settings as dj_settings

        tag = BlogTag.objects.create(name='Quantum Mechanics')
        admin_client = APIClient()
        admin_client.force_authenticate(user=self.author)

        create_resp = admin_client.post(
            f'/{dj_settings.CUSTOM_ADMIN_API_PREFIX}models/blog/blogpost/',
            {
                'category': self.cat.pk,
                'title': 'Streamlined Blog With References',
                'content': '<p>Opening physics notes from laboratory experiments.</p><p>Second paragraph explanation.</p>',
                'tags': [tag.pk],
                'acknowledgement_note': 'Adapted from lecture notes with permission.',
                'status': 'published',
                '_inlines': {
                    'blogpostreference': [
                        {
                            'reference_type': 'source',
                            'title': 'Griffiths Quantum Mechanics',
                            'url': 'https://example.com/griffiths',
                            'note': 'Chapter 2',
                            'display_order': 1,
                        },
                        {
                            'reference_type': 'copyright',
                            'title': 'Creative Commons CC BY 4.0',
                            'url': '',
                            'note': 'Diagram attribution',
                            'display_order': 2,
                        },
                    ],
                },
            },
            format='json',
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        created = create_resp.json()
        self.assertEqual(created['author']['id'], self.author.pk)
        self.assertTrue(created['excerpt'].startswith('Opening physics notes'))
        self.assertEqual(len(created['tags']), 1)
        self.assertEqual(len(created['_inlines']['blogpostreference']), 2)

        # Authenticated reader sees references & acknowledgement_note
        self.client.force_authenticate(user=self.reader)
        detail = self.client.get(f'/api/v1/blog/posts/{created["slug"]}/')
        self.assertEqual(detail.status_code, status.HTTP_200_OK)
        body = detail.json()
        self.assertEqual(body['acknowledgement_note'], 'Adapted from lecture notes with permission.')
        self.assertEqual(len(body['references']), 2)
        self.assertEqual(body['references'][0]['reference_type'], 'source')
        self.assertEqual(body['references'][0]['url'], 'https://example.com/griffiths')
        self.assertEqual(BlogPostReference.objects.filter(post_id=created['id']).count(), 2)

    def test_blog_reader_profile_readonly_identity_and_superuser_only_print(self):
        # Regular reader gets can_print_pdf=False; active superuser gets can_print_pdf=True
        self.client.force_authenticate(user=self.reader)
        reader_article = self.client.get(f'/api/v1/blog/posts/{self.post.slug}/').json()
        self.assertFalse(reader_article['can_print_pdf'])

        su_client = APIClient()
        su_client.force_authenticate(user=self.author)
        su_article = su_client.get(f'/api/v1/blog/posts/{self.post.slug}/').json()
        self.assertTrue(su_article['can_print_pdf'])

        # Passwordless Blog Reader signs in with Username + Email (no password)
        blog_client = APIClient()
        login_res = blog_client.post(
            '/api/v1/auth/blog-reader/',
            {'name': 'Rafiqul Islam', 'email': 'rafiq@reader.test'},
            format='json',
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)

        # Read, like, bookmark, and comment on post
        self.assertEqual(blog_client.get(f'/api/v1/blog/posts/{self.post.slug}/').status_code, status.HTTP_200_OK)
        self.assertEqual(
            blog_client.post(f'/api/v1/blog/posts/{self.post.slug}/react/', {'reaction_type': 'like'}, format='json').status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(blog_client.post(f'/api/v1/blog/posts/{self.post.slug}/bookmark/').status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            blog_client.post(f'/api/v1/blog/posts/{self.post.slug}/comments/', {'content': 'Helpful!'}, format='json').status_code,
            status.HTTP_201_CREATED,
        )

        # Profile returns reading activity + bookmarks and allows updating general fields only (username & email immutable)
        prof_res = blog_client.get('/api/v1/blog/profile/')
        self.assertEqual(prof_res.status_code, status.HTTP_200_OK)
        prof_data = prof_res.json()
        self.assertTrue(prof_data['can_edit_profile'])
        self.assertEqual(prof_data['email'], 'rafiq@reader.test')
        self.assertEqual(prof_data['stats']['articles_read_count'], 1)
        self.assertEqual(prof_data['stats']['bookmarks_count'], 1)
        self.assertEqual(prof_data['stats']['liked_count'], 1)
        self.assertEqual(prof_data['stats']['comments_count'], 1)
        self.assertEqual(len(prof_data['bookmarked_posts']), 1)
        self.assertEqual(len(prof_data['liked_posts']), 1)
        self.assertEqual(len(prof_data['read_history']), 1)

        patch_res = blog_client.patch(
            '/api/v1/blog/profile/',
            {
                'username': 'hacked_name',
                'email': 'hacked@evil.test',
                'profession': 'Physicist',
                'location': 'Dhaka, Bangladesh',
                'interest_field': 'Quantum Computing',
            },
            format='json',
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        patched = patch_res.json()
        self.assertEqual(patched['email'], 'rafiq@reader.test')
        self.assertNotEqual(patched['username'], 'hacked_name')
        self.assertEqual(patched['profile']['profession'], 'Physicist')
        self.assertEqual(patched['profile']['location'], 'Dhaka, Bangladesh')

        # Passwordless blog_only session with a protected/superuser email cannot read/edit protected UserProfile or print PDF
        impersonate_client = APIClient()
        impersonate_client.post(
            '/api/v1/auth/blog-reader/',
            {'name': 'Tester', 'email': self.author.email},
            format='json',
        )
        self.assertFalse(impersonate_client.get(f'/api/v1/blog/posts/{self.post.slug}/').json()['can_print_pdf'])
        locked_prof = impersonate_client.get('/api/v1/blog/profile/').json()
        self.assertFalse(locked_prof['can_edit_profile'])
        self.assertIsNone(locked_prof['profile'])
        self.assertEqual(
            impersonate_client.patch('/api/v1/blog/profile/', {'location': 'Override'}, format='json').status_code,
            status.HTTP_403_FORBIDDEN,
        )
