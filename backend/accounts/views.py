
from django.conf import settings
from django.contrib.auth import get_user_model
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import ensure_csrf_cookie, csrf_protect

from rest_framework import generics, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated

from rest_framework_simplejwt.serializers import (
    TokenObtainPairSerializer,
    TokenRefreshSerializer,
)
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError

from .serializers import RegisterSerializer
from django.contrib.auth import authenticate

from rest_framework.parsers import (
    JSONParser,
    MultiPartParser,
    FormParser,
)

from .models import UserProfile
from .serializers import (
    UserProfileSerializer,
    PasswordChangeSerializer,
)


User = get_user_model()


def set_auth_cookies(response, access, refresh=None):
    secure = not settings.DEBUG
    same_site = getattr(settings, "JWT_AUTH_COOKIE_SAMESITE", "Lax")

    response.set_cookie(
        key=getattr(settings, "JWT_AUTH_COOKIE", "access_token"),
        value=access,
        max_age=30 * 60,
        httponly=True,
        secure=secure,
        samesite=same_site,
        path="/",
    )

    if refresh:
        response.set_cookie(
            key=getattr(settings, "JWT_AUTH_REFRESH_COOKIE", "refresh_token"),
            value=refresh,
            max_age=24 * 60 * 60,
            httponly=True,
            secure=secure,
            samesite=same_site,
            path="/",
        )


def clear_auth_cookies(response):
    same_site = getattr(settings, "JWT_AUTH_COOKIE_SAMESITE", "Lax")

    response.delete_cookie(
        getattr(settings, "JWT_AUTH_COOKIE", "access_token"),
        path="/",
        samesite=same_site,
    )

    response.delete_cookie(
        getattr(settings, "JWT_AUTH_REFRESH_COOKIE", "refresh_token"),
        path="/",
        samesite=same_site,
    )


@method_decorator(csrf_protect, name="dispatch")
class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    authentication_classes = []

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        user = serializer.save()
        refresh = RefreshToken.for_user(user)

        response = Response(
            {"user": RegisterSerializer(user).data},
            status=status.HTTP_201_CREATED,
        )

        set_auth_cookies(
            response,
            access=str(refresh.access_token),
            refresh=str(refresh),
        )

        return response



@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        identifier = request.data.get("identifier", "").strip()
        password = request.data.get("password", "")

        if not identifier or not password:
            return Response(
                {"detail": "Please enter your username/email and password."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user_obj = (
            User.objects.filter(username__iexact=identifier).first()
            or User.objects.filter(email__iexact=identifier).first()
        )

        if user_obj:
            user = authenticate(
                request,
                username=user_obj.username,
                password=password,
            )
        else:
            user = None

        if user is None:
            return Response(
                {"detail": "Invalid username/email or password."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        refresh = RefreshToken.for_user(user)

        response = Response({
            "message": "Login successful.",
            "user": {
                "id": user.id,
                "username": user.username,
                "email": user.email,
            },
        })

        set_auth_cookies(
            response,
            access=str(refresh.access_token),
            refresh=str(refresh),
        )

        return response



@method_decorator(csrf_protect, name="dispatch")
class RefreshView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        refresh_token = request.COOKIES.get(
            getattr(settings, "JWT_AUTH_REFRESH_COOKIE", "refresh_token")
        )

        if not refresh_token:
            return Response(
                {"detail": "Refresh token is missing."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        serializer = TokenRefreshSerializer(
            data={"refresh": refresh_token}
        )
        serializer.is_valid(raise_exception=True)

        response = Response({"detail": "Token refreshed."})

        set_auth_cookies(
            response,
            access=serializer.validated_data["access"],
            refresh=serializer.validated_data.get("refresh"),
        )

        return response


@method_decorator(csrf_protect, name="dispatch")
class LogoutView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        refresh_token = request.COOKIES.get(
            getattr(settings, "JWT_AUTH_REFRESH_COOKIE", "refresh_token")
        )

        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except TokenError:
                # An invalid or expired refresh token cannot be reused.
                pass

        response = Response(
            {"detail": "Logged out successfully."},
            status=status.HTTP_200_OK,
        )

        clear_auth_cookies(response)

        return response


class ProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({
            "id": request.user.id,
            "username": request.user.username,
            "email": request.user.email,
        })


@ensure_csrf_cookie
def csrf_token_view(request):
    return JsonResponse({"csrfToken": get_token(request)})


class ProfileDetailsView(APIView):
    permission_classes = [IsAuthenticated]

    parser_classes = [
        JSONParser,
        MultiPartParser,
        FormParser,
    ]

    def get_profile(self, user):
        profile, created = UserProfile.objects.get_or_create(
            user=user
        )
        return profile

    def get(self, request):
        profile = self.get_profile(request.user)

        serializer = UserProfileSerializer(
            profile,
            context={"request": request},
        )

        return Response(serializer.data)

    def patch(self, request):
        profile = self.get_profile(request.user)

        serializer = UserProfileSerializer(
            profile,
            data=request.data,
            partial=True,
            context={"request": request},
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response({
            "message": "Profile updated successfully.",
            "profile": serializer.data,
        })


class PasswordChangeView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = PasswordChangeSerializer(
            data=request.data,
            context={"request": request},
        )

        serializer.is_valid(raise_exception=True)

        request.user.set_password(
            serializer.validated_data["new_password"]
        )

        request.user.save(update_fields=["password"])

        return Response({
            "message": "Password changed successfully."
        })
