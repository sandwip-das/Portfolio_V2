from django.urls import path

from .views import (
    BlogBookmarkListView,
    BlogBookmarkToggleView,
    BlogBootstrapView,
    BlogCommentCreateView,
    BlogCommentDetailView,
    BlogCommentReactionToggleView,
    BlogPostDetailView,
    BlogPostListView,
    BlogReactionToggleView,
    BlogReaderProfileView,
)

urlpatterns = [
    path('bootstrap/', BlogBootstrapView.as_view(), name='blog-bootstrap'),
    path('posts/', BlogPostListView.as_view(), name='blog-post-list'),
    path('posts/<slug:slug>/', BlogPostDetailView.as_view(), name='blog-post-detail'),
    path('posts/<slug:slug>/react/', BlogReactionToggleView.as_view(), name='blog-post-react'),
    path('posts/<slug:slug>/bookmark/', BlogBookmarkToggleView.as_view(), name='blog-post-bookmark'),
    path('posts/<slug:slug>/comments/', BlogCommentCreateView.as_view(), name='blog-comment-create'),
    path('bookmarks/', BlogBookmarkListView.as_view(), name='blog-bookmark-list'),
    path('profile/', BlogReaderProfileView.as_view(), name='blog-reader-profile'),
    path('comments/<int:comment_id>/', BlogCommentDetailView.as_view(), name='blog-comment-detail'),
    path('comments/<int:comment_id>/react/', BlogCommentReactionToggleView.as_view(), name='blog-comment-react'),
]
