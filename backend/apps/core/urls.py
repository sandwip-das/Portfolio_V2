"""Public Auth and Portfolio REST API routes."""

from django.urls import path

from .auth_views import (
    BlogReaderAuthView,
    CSRFCookieView,
    ChangePasswordView,
    CurrentUserProfileView,
    LoginView,
    LogoutView,
    OAuthConfigView,
    OAuthExchangeView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    RefreshTokenView,
    RegisterView,
    ResendOTPView,
    VerifyOTPView,
)
from .views import (
    ContactSubmitView,
    MyPortfolioActivityView,
    PortfolioBootstrapView,
    ReviewSubmitView,
    ServiceBookingSubmitView,
    VisitorTrackView,
)

auth_urlpatterns = [
    path('csrf/', CSRFCookieView.as_view(), name='auth-csrf'),
    path('blog-reader/', BlogReaderAuthView.as_view(), name='auth-blog-reader'),
    path('register/', RegisterView.as_view(), name='auth-register'),
    path('verify-otp/', VerifyOTPView.as_view(), name='auth-verify-otp'),
    path('resend-otp/', ResendOTPView.as_view(), name='auth-resend-otp'),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('refresh/', RefreshTokenView.as_view(), name='auth-refresh'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('password-reset/request/', PasswordResetRequestView.as_view(), name='auth-password-reset-request'),
    path('password-reset/confirm/', PasswordResetConfirmView.as_view(), name='auth-password-reset-confirm'),
    path('oauth/config/', OAuthConfigView.as_view(), name='auth-oauth-config'),
    path('oauth/exchange/', OAuthExchangeView.as_view(), name='auth-oauth-exchange'),
    path('me/', CurrentUserProfileView.as_view(), name='auth-me'),
    path('change-password/', ChangePasswordView.as_view(), name='auth-change-password'),
]

core_urlpatterns = [
    path('bootstrap/', PortfolioBootstrapView.as_view(), name='core-bootstrap'),
    path('bookings/', ServiceBookingSubmitView.as_view(), name='core-booking-submit'),
    path('reviews/', ReviewSubmitView.as_view(), name='core-review-submit'),
    path('contact/', ContactSubmitView.as_view(), name='core-contact-submit'),
    path('visitors/track/', VisitorTrackView.as_view(), name='core-visitor-track'),
    path('my-activity/', MyPortfolioActivityView.as_view(), name='core-my-activity'),
]
