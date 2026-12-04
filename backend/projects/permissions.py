from rest_framework.permissions import BasePermission

from accounts.models import Membership
from .models import Project


def get_user_membership(user, organization):
    return Membership.objects.filter(
        user=user,
        organization=organization,
    ).first()


def is_owner_or_admin(membership):
    return (
        membership is not None
        and membership.role in [
            Membership.Role.OWNER,
            Membership.Role.ADMIN,
        ]
    )


def is_project_member(user, project):
    return project.members.filter(user=user).exists()


def can_view_project(user, project):
    membership = get_user_membership(
        user,
        project.organization,
    )

    return (
        is_owner_or_admin(membership)
        or (
            membership is not None
            and is_project_member(user, project)
        )
    )


def can_manage_project(user, project):
    membership = get_user_membership(
        user,
        project.organization,
    )

    return is_owner_or_admin(membership)


class IsProjectMember(BasePermission):
    def has_object_permission(self, request, view, obj):
        project = obj if isinstance(obj, Project) else obj.project
        return can_view_project(request.user, project)


class CanManageProject(BasePermission):
    def has_object_permission(self, request, view, obj):
        project = obj if isinstance(obj, Project) else obj.project
        return can_manage_project(request.user, project)