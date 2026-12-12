"""
Centralized transactional email utilities supporting Celery async queue
with graceful background-thread fallback when Celery/Redis broker is offline.
"""

import logging
import threading

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.mail import EmailMessage

logger = logging.getLogger(__name__)


def get_owner_notification_email() -> str:
    """Return the first active superuser email or fallback DEFAULT_FROM_EMAIL."""
    UserModel = get_user_model()
    superuser = (
        UserModel.objects.filter(is_superuser=True, is_active=True)
        .exclude(email='')
        .order_by('id')
        .first()
    )
    if superuser and superuser.email:
        return superuser.email
    return getattr(settings, 'DEFAULT_FROM_EMAIL', 'admin@example.com')


def _send_direct(subject: str, body: str, from_email: str, to_emails: list[str], reply_to: str | None) -> None:
    headers = {'Reply-To': reply_to} if reply_to else {}
    try:
        message = EmailMessage(
            subject=subject,
            body=body,
            from_email=from_email,
            to=to_emails,
            headers=headers,
        )
        message.send(fail_silently=False)
    except Exception as exc:
        logger.warning('Transactional email delivery warning to %s: %s', to_emails, exc)


def dispatch_email(subject: str, body: str, to_email: str | list[str], reply_to: str | None = None) -> None:
    """
    Dispatch email cleanly: uses Celery eager/broker queue when configured,
    or falls back to synchronous call in tests / daemon thread in dev.
    """
    recipients = [to_email] if isinstance(to_email, str) else list(to_email)
    recipients = [email for email in recipients if email]
    if not recipients:
        return

    from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@example.com')

    if getattr(settings, 'CELERY_TASK_ALWAYS_EAGER', True):
        if getattr(settings, 'RUNNING_TESTS', False):
            _send_direct(subject, body, from_email, recipients, reply_to)
        else:
            thread = threading.Thread(
                target=_send_direct,
                args=(subject, body, from_email, recipients, reply_to),
                daemon=True,
            )
            thread.start()
        return

    try:
        from apps.common.tasks import send_email_task

        send_email_task.delay(subject, body, from_email, recipients, reply_to)
    except Exception:
        thread = threading.Thread(
            target=_send_direct,
            args=(subject, body, from_email, recipients, reply_to),
            daemon=True,
        )
        thread.start()
