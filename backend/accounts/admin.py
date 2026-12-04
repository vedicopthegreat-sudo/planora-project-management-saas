
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User, Organization, Membership, Invitation


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    pass


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "created_by", "created_at")
    search_fields = ("name", "slug")
    list_filter = ("created_at",)


@admin.register(Membership)
class MembershipAdmin(admin.ModelAdmin):
    list_display = ("user", "organization", "role", "joined_at")
    search_fields = ("user__username", "organization__name")
    list_filter = ("role",)


@admin.register(Invitation)
class InvitationAdmin(admin.ModelAdmin):
    list_display = (
        "email",
        "organization",
        "role",
        "status",
        "invited_by",
        "expires_at",
    )
    search_fields = ("email", "organization__name")
    list_filter = ("status", "role")
    readonly_fields = ("token", "created_at", "accepted_at")
