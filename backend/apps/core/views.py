"""
Public portfolio DRF endpoints:
- SSR bootstrap payload (zero admin or private field leakage)
- Throttled and sanitized Service Bookings, Reviews, and Contact Inquiries
- 3NF SiteVisitorTrack recording
"""

import datetime
import uuid

from django.db.models import Prefetch
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.email_utils import dispatch_email, get_owner_notification_email
from apps.common.permissions import IsFullAccountUser
from apps.common.throttles import PublicFormRateThrottle

from .models import (
    CoreSiteSettings,
    NavbarMenu,
    ProfessionalTraining,
    Project,
    Review,
    Service,
    ServiceBooking,
    SiteVisitorTrack,
    SkillCategory,
    SocialLink,
)
from .serializers import (
    AcademicBackgroundSerializer,
    ContactMessageCreateSerializer,
    CoreSiteSettingsPublicSerializer,
    ExperienceSerializer,
    NavbarMenuSerializer,
    ProfessionalTrainingSerializer,
    ProjectSerializer,
    PublicReviewSerializer,
    ReviewCreateSerializer,
    ServiceBookingCreateSerializer,
    ServiceSerializer,
    SkillCategorySerializer,
    SocialLinkSerializer,
    VisitorTrackSerializer,
)


def _client_ip(request) -> str | None:
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR')
    if forwarded:
        return forwarded.split(',')[0].strip()
    return request.META.get('REMOTE_ADDR')


class PortfolioBootstrapView(APIView):
    """
    Aggregates all public landing-page data driven from CoreSiteSettings
    for Next.js Server-Side Rendering (SSR) without exposing admin routes.
    """

    permission_classes = [AllowAny]

    def get(self, request):
        site_settings = CoreSiteSettings.get_solo()
        navbar_menus = NavbarMenu.objects.filter(settings=site_settings, is_visible=True).order_by('display_order', 'id')
        social_links = SocialLink.objects.filter(settings=site_settings, is_active=True).order_by('display_order', 'id')
        academics = site_settings.academic_backgrounds.order_by('display_order', 'id')
        experiences = site_settings.experiences.order_by('-is_current', '-start_date', 'id')
        skill_categories = SkillCategory.objects.filter(settings=site_settings).prefetch_related(
            Prefetch('skills__technology')
        ).order_by('display_order', 'id')

        trainings_qs = site_settings.trainings_and_certifications.order_by('display_order', 'id')
        trainings = [t for t in trainings_qs if t.record_type == ProfessionalTraining.RecordType.TRAINING]
        certifications = [t for t in trainings_qs if t.record_type == ProfessionalTraining.RecordType.CERTIFICATION]

        projects = (
            Project.objects.filter(settings=site_settings)
            .prefetch_related('technologies', 'gallery_images')
            .order_by('display_order', '-created_at')
        )
        services = (
            Service.objects.filter(settings=site_settings, is_active=True)
            .prefetch_related('features')
            .order_by('display_order', 'id')
        )
        reviews = Review.objects.filter(is_approved=True).order_by('-created_at')[:30]

        return Response(
            {
                'site_settings': CoreSiteSettingsPublicSerializer(site_settings, context={'request': request}).data,
                'navbar_menus': NavbarMenuSerializer(navbar_menus, many=True).data,
                'social_links': SocialLinkSerializer(social_links, many=True, context={'request': request}).data,
                'academic_backgrounds': AcademicBackgroundSerializer(academics, many=True, context={'request': request}).data,
                'experiences': ExperienceSerializer(experiences, many=True, context={'request': request}).data,
                'skill_categories': SkillCategorySerializer(skill_categories, many=True, context={'request': request}).data,
                'trainings': ProfessionalTrainingSerializer(trainings, many=True, context={'request': request}).data,
                'certifications': ProfessionalTrainingSerializer(certifications, many=True, context={'request': request}).data,
                'projects': ProjectSerializer(projects, many=True, context={'request': request}).data,
                'services': ServiceSerializer(services, many=True).data,
                'reviews': PublicReviewSerializer(reviews, many=True, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class ServiceBookingSubmitView(APIView):
    """Public glossy service booking submission with email notifications."""

    permission_classes = [AllowAny]
    throttle_classes = [PublicFormRateThrottle]

    def post(self, request):
        serializer = ServiceBookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user if request.user.is_authenticated else None
        booking = serializer.save(user=user)

        owner_email = get_owner_notification_email()
        dispatch_email(
            subject=f'New Service Booking: {booking.service.title}',
            body=(
                f'Client: {booking.client_name} ({booking.client_email})\n'
                f'Phone: {booking.client_phone}\n'
                f'Dates: {booking.date_from} to {booking.date_to}\n'
                f'Time: {booking.time_from} - {booking.time_to}\n'
                f'Message: {booking.additional_message}'
            ),
            to_email=owner_email,
            reply_to=booking.client_email,
        )
        dispatch_email(
            subject=f'Booking Request Received: {booking.service.title}',
            body=(
                f'Hi {booking.client_name},\n\n'
                f'Thank you for requesting "{booking.service.title}". '
                f'Your requested window ({booking.date_from} to {booking.date_to}, '
                f'{booking.time_from} - {booking.time_to}) is currently Pending Review. '
                f'We will email you once it is confirmed.\n'
            ),
            to_email=booking.client_email,
            reply_to=owner_email,
        )

        return Response(
            {
                'detail': 'Booking request received. We will confirm your time slot by email.',
                'id': booking.pk,
                'status': booking.status,
            },
            status=status.HTTP_201_CREATED,
        )


class ReviewSubmitView(APIView):
    """Public testimonial submission held in pending moderation until superuser approval."""

    permission_classes = [AllowAny]
    throttle_classes = [PublicFormRateThrottle]

    def post(self, request):
        serializer = ReviewCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = request.user if request.user.is_authenticated else None
        review = serializer.save(user=user, is_approved=False, is_read=False)

        dispatch_email(
            subject=f'New Portfolio Review Submitted ({review.rating}/5)',
            body=(
                f'From: {review.reviewer_name}\n'
                f'Profession: {review.profession}\n'
                f'Comment: {review.comment}'
            ),
            to_email=get_owner_notification_email(),
        )

        return Response(
            {
                'detail': 'Thank you for your review! It will appear once approved.',
                'id': review.pk,
            },
            status=status.HTTP_201_CREATED,
        )


class ContactSubmitView(APIView):
    """Public glossy contact inquiry form."""

    permission_classes = [AllowAny]
    throttle_classes = [PublicFormRateThrottle]

    def post(self, request):
        serializer = ContactMessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        contact = serializer.save(is_read=False)

        dispatch_email(
            subject=f'Portfolio Contact: {contact.subject}',
            body=(
                f'Name: {contact.sender_name}\n'
                f'Email: {contact.sender_email}\n'
                f'Phone: {contact.sender_phone}\n\n'
                f'{contact.message}'
            ),
            to_email=get_owner_notification_email(),
            reply_to=contact.sender_email,
        )

        return Response(
            {'detail': 'Your message has been sent successfully.', 'id': contact.pk},
            status=status.HTTP_201_CREATED,
        )


class VisitorTrackView(APIView):
    """Logs/refreshes active 30-minute visitor tracks without duplicating user profile columns."""

    permission_classes = [AllowAny]

    def post(self, request):
        serializer = VisitorTrackSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        session_key = data.get('session_key') or request.session.session_key
        if not session_key:
            request.session.create()
            session_key = request.session.session_key or str(uuid.uuid4())

        user = request.user if request.user.is_authenticated else None
        cutoff = timezone.now() - datetime.timedelta(minutes=30)
        track = (
            SiteVisitorTrack.objects.filter(session_key=session_key, last_activity__gte=cutoff)
            .order_by('-last_activity')
            .first()
        )

        if track:
            track.visited_path = data['visited_path']
            if user and not track.user_id:
                track.user = user
            track.save(update_fields=['visited_path', 'user', 'last_activity'])
        else:
            track = SiteVisitorTrack.objects.create(
                user=user,
                ip_address=_client_ip(request),
                user_agent=request.META.get('HTTP_USER_AGENT', '')[:512],
                browsing_source=data.get('browsing_source', '')[:512] or request.META.get('HTTP_REFERER', '')[:512],
                visited_path=data['visited_path'],
                session_key=session_key,
            )

        return Response({'session_key': session_key, 'track_id': track.pk}, status=status.HTTP_200_OK)


class MyPortfolioActivityView(APIView):
    """IDOR-safe endpoint returning only request.user's submitted bookings and reviews."""

    permission_classes = [IsFullAccountUser]

    def get(self, request):
        bookings = (
            ServiceBooking.objects.filter(user=request.user)
            .select_related('service')
            .order_by('-created_at')[:30]
        )
        reviews = Review.objects.filter(user=request.user).order_by('-created_at')[:20]

        return Response(
            {
                'bookings': [
                    {
                        'id': b.pk,
                        'service_title': b.service.title,
                        'date_from': b.date_from.isoformat(),
                        'date_to': b.date_to.isoformat(),
                        'time_from': b.time_from.isoformat(),
                        'time_to': b.time_to.isoformat(),
                        'status': b.status,
                        'created_at': b.created_at.isoformat(),
                    }
                    for b in bookings
                ],
                'reviews': [
                    {
                        'id': r.pk,
                        'rating': r.rating,
                        'comment': r.comment,
                        'is_approved': r.is_approved,
                        'created_at': r.created_at.isoformat(),
                    }
                    for r in reviews
                ],
            },
            status=status.HTTP_200_OK,
        )
