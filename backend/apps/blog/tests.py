from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from .models import BlogCategory, BlogComment, BlogPost, BlogSiteSettings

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
