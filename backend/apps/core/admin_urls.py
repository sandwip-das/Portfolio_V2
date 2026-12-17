"""Obscured Superuser-Only Custom Admin CRM API routes."""

from django.urls import path

from apps.lms.views import (
    AdminIssueAccessCodeView,
    AdminManualGradeAttemptView,
    AdminManualGradeRunCodeView,
    AdminPendingGradingListView,
)

from .admin_api import (
    AdminBookingActionView,
    AdminBulkActionView,
    AdminBulkQuickEditView,
    AdminFKAutocompleteView,
    AdminModelDetailView,
    AdminModelListCreateView,
    AdminNotificationBellView,
    AdminSchemaIndexView,
    AdminSelfChangePasswordView,
    AdminSetUserPasswordView,
    AdminSkillBatchAddView,
    SuperuserAdminLoginView,
    SuperuserAdminLogoutView,
    SuperuserSessionVerifyView,
)

urlpatterns = [
    path('auth/login/', SuperuserAdminLoginView.as_view(), name='custom-admin-login'),
    path('auth/logout/', SuperuserAdminLogoutView.as_view(), name='custom-admin-logout'),
    path('auth/verify/', SuperuserSessionVerifyView.as_view(), name='custom-admin-verify'),
    path('auth/change-password/', AdminSelfChangePasswordView.as_view(), name='custom-admin-change-password'),
    path('schema/', AdminSchemaIndexView.as_view(), name='custom-admin-schema'),
    path('notifications/', AdminNotificationBellView.as_view(), name='custom-admin-notifications'),
    path('skills/batch-add/', AdminSkillBatchAddView.as_view(), name='custom-admin-skill-batch-add'),
    path('bookings/<int:booking_id>/<str:action_name>/', AdminBookingActionView.as_view(), name='custom-admin-booking-action'),
    path('users/<int:user_id>/set-password/', AdminSetUserPasswordView.as_view(), name='custom-admin-user-set-password'),
    path('lms/attempts/', AdminPendingGradingListView.as_view(), name='custom-admin-lms-attempts-list'),
    path('lms/attempts/<int:attempt_id>/grade/', AdminManualGradeAttemptView.as_view(), name='custom-admin-lms-grade-attempt'),
    path('lms/run-code/', AdminManualGradeRunCodeView.as_view(), name='custom-admin-lms-run-code'),
    path('lms/access-codes/issue/', AdminIssueAccessCodeView.as_view(), name='custom-admin-lms-issue-code'),
    path('fk-options/<str:app_label>/<str:model_name>/', AdminFKAutocompleteView.as_view(), name='custom-admin-fk-options'),
    path('models/<str:app_label>/<str:model_name>/', AdminModelListCreateView.as_view(), name='custom-admin-model-list'),
    path('models/<str:app_label>/<str:model_name>/quick-edit/', AdminBulkQuickEditView.as_view(), name='custom-admin-model-quick-edit'),
    path('models/<str:app_label>/<str:model_name>/bulk-action/', AdminBulkActionView.as_view(), name='custom-admin-model-bulk-action'),
    path('models/<str:app_label>/<str:model_name>/<int:pk>/', AdminModelDetailView.as_view(), name='custom-admin-model-detail'),
]
