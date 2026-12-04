
from http.cookies import SimpleCookie

from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import (
    InvalidToken,
    TokenError,
)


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


class CookieJWTWebSocketMiddleware:
    """
    Authenticate WebSocket connections using the existing
    HttpOnly access_token cookie.

    Unauthenticated connections receive AnonymousUser.
    """

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        from django.contrib.auth.models import AnonymousUser

        scope = dict(scope)

        cookies = SimpleCookie()

        headers = dict(scope.get("headers", []))

        cookie_header = headers.get(b"cookie", b"")

        try:
            cookies.load(cookie_header.decode("latin-1"))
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
    Convenience wrapper for WebSocket JWT authentication.
    """

    return CookieJWTWebSocketMiddleware(inner)
