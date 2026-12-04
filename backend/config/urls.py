from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static


urlpatterns = [
    path("admin/", admin.site.urls),

    # Authentication and user profiles
    path(
        "api/auth/",
        include("accounts.urls"),
    ),

    # Organizations and invitations
    path(
        "api/organizations/",
        include("accounts.organization_urls"),
    ),

    # Projects, tasks, subtasks and project dashboard
    path(
        "api/projects/",
        include("projects.urls"),
    ),
]


if settings.DEBUG:
    urlpatterns += static(
        settings.MEDIA_URL,
        document_root=settings.MEDIA_ROOT,
    )