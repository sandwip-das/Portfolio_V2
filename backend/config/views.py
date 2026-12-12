"""Base health-check endpoints for container orchestration and uptime checks."""

from django.db import connections
from django.db.utils import OperationalError
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(['GET'])
@permission_classes([AllowAny])
def health_check(request):
    """Verify API server and active database connectivity."""
    db_ok = True
    db_engine = connections['default'].vendor
    try:
        with connections['default'].cursor() as cursor:
            cursor.execute('SELECT 1')
            cursor.fetchone()
    except OperationalError:
        db_ok = False

    http_status = status.HTTP_200_OK if db_ok else status.HTTP_503_SERVICE_UNAVAILABLE
    return Response(
        {
            'status': 'ok' if db_ok else 'degraded',
            'service': 'portfolio-v2-backend',
            'database': {
                'connected': db_ok,
                'engine': db_engine,
            },
        },
        status=http_status,
    )
