from django.urls import path

from .views import (
    RegisterView,
    LoginView,
    RefreshView,
    LogoutView,
    ProfileView,
    ProfileDetailsView,
    PasswordChangeView,
    csrf_token_view,
)


urlpatterns = [
    path("register/", RegisterView.as_view(), name="register"),
    path("login/", LoginView.as_view(), name="login"),
    path("token/refresh/", RefreshView.as_view(), name="token_refresh"),
    path("logout/", LogoutView.as_view(), name="logout"),

    # Existing basic profile endpoint
    path("profile/", ProfileView.as_view(), name="profile"),

    # Extended profile endpoint
    path(
        "profile/details/",
        ProfileDetailsView.as_view(),
        name="profile_details",
    ),

    # Password change
    path(
        "password/change/",
        PasswordChangeView.as_view(),
        name="password_change",
    ),

    # CSRF
    path("csrf/", csrf_token_view, name="csrf"),
]