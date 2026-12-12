from django.apps import AppConfig


class LMSConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.lms'
    verbose_name = 'Python Scientific & Physics LMS'

    def ready(self):
        import apps.lms.signals  # noqa: F401
