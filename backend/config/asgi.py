
"""
ASGI config for Planora.

Supports normal Django HTTP requests and authenticated
project WebSocket connections.
"""

import os

from django.core.asgi import get_asgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

# Initialize Django before importing application routes and consumers.
django_asgi_application = get_asgi_application()

from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator

from accounts.websocket_auth import CookieJWTWebSocketAuthStack
from projects.routing import websocket_urlpatterns


application = ProtocolTypeRouter({
    "http": django_asgi_application,

    "websocket": AllowedHostsOriginValidator(
        CookieJWTWebSocketAuthStack(
            URLRouter(websocket_urlpatterns)
        )
    ),
})
