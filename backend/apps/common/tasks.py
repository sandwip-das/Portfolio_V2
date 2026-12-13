from celery import shared_task
from django.core.mail import EmailMessage


@shared_task(bind=True, max_retries=3, default_retry_delay=15)
def send_email_task(self, subject: str, body: str, from_email: str, to_emails: list[str], reply_to: str | None = None):
    """Asynchronous Celery task delivering platform transactional emails."""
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
        raise self.retry(exc=exc)
