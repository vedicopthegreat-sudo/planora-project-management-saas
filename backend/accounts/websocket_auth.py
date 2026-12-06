
from http.cookies import SimpleCookie
from urllib.parse import parse_qs
import re

from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from django.core import signing

from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import (
    InvalidToken,
    TokenError,
)


WEBSOCKET_TICKET_SALT = "planora.project.websocket"
WEBSOCKET_TICKET_MAX_AGE = 45


@database_sync_to_async
def get_user_from_token(raw_token):
    """
    Validate the JWT and retrieve its associated Django user.
    """

    jwt_authentication = JWTAuthentication()

    try:
        validated_token = jwt_authentication.get_validated_token(
            raw_token
        )

        user = jwt_authentication.get_user(validated_token)

        if not user or not user.is_active:
            return None

        return user

    except (InvalidToken, TokenError):
        return None


@database_sync_to_async
def get_active_user_by_id(user_id):
    """
    Retrieve an active user using the ID contained in a
    validated WebSocket ticket.
    """

    User = get_user_model()

    try:
        return User.objects.get(
            pk=user_id,
            is_active=True,
        )
    except (User.DoesNotExist, ValueError, TypeError):
        return None


def get_project_id_from_path(path):
    """
    Extract the project ID from the WebSocket URL.

    Middleware runs before URLRouter, so scope['url_route']
    is not available yet.
    """

    match = re.fullmatch(
        r"/ws/projects/(?P<project_id>\d+)/",
        path or "",
    )

    if not match:
        return None

    return match.group("project_id")


class CookieJWTWebSocketMiddleware:
    """
    Authenticate WebSocket connections using either:

    1. A short-lived, signed, project-specific ticket.
    2. The existing HttpOnly access_token cookie.

    Invalid tickets and invalid cookies result in AnonymousUser.
    """

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        from django.contrib.auth.models import AnonymousUser

        scope = dict(scope)

        # ----------------------------------------------------
        # OPTION 1: Authenticate using a short-lived ticket
        # ----------------------------------------------------

        query_string = scope.get(
            "query_string",
            b"",
        ).decode("utf-8", errors="replace")

        query_params = parse_qs(
            query_string,
            keep_blank_values=True,
        )

        ticket_values = query_params.get("ticket", [])
        ticket = ticket_values[0] if ticket_values else None

        if ticket:
            user = None

            try:
                payload = signing.loads(
                    ticket,
                    salt=WEBSOCKET_TICKET_SALT,
                    max_age=WEBSOCKET_TICKET_MAX_AGE,
                )

                requested_project_id = get_project_id_from_path(
                    scope.get("path", "")
                )

                ticket_project_id = str(
                    payload.get("project_id", "")
                )

                user_id = payload.get("user_id")

                # The ticket must belong to this exact project.
                if (
                    requested_project_id is not None
                    and ticket_project_id == requested_project_id
                    and user_id is not None
                ):
                    user = await get_active_user_by_id(user_id)

            except (
                signing.BadSignature,
                TypeError,
                ValueError,
                AttributeError,
            ):
                user = None

            # Do not fall back to cookies if a supplied ticket
            # is invalid or expired.
            scope["user"] = user or AnonymousUser()

            return await self.inner(scope, receive, send)

        # ----------------------------------------------------
        # OPTION 2: Preserve existing JWT cookie authentication
        # ----------------------------------------------------

        cookies = SimpleCookie()

        headers = dict(scope.get("headers", []))

        cookie_header = headers.get(
            b"cookie",
            b"",
        )

        try:
            cookies.load(
                cookie_header.decode("latin-1")
            )
        except Exception:
            cookies = SimpleCookie()

        access_cookie = cookies.get("access_token")

        if access_cookie is None:
            scope["user"] = AnonymousUser()
        else:
            user = await get_user_from_token(
                access_cookie.value
            )

            scope["user"] = user or AnonymousUser()

        return await self.inner(scope, receive, send)


def CookieJWTWebSocketAuthStack(inner):
    """
    Convenience wrapper for WebSocket authentication.
    """

    return CookieJWTWebSocketMiddleware(inner)
