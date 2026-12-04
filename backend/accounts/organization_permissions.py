
from rest_framework.permissions import BasePermission

from .models import Organization, Membership, Invitation


class OrganizationPermissionMixin:
    """
    Shared helper for retrieving an object's organization
    and checking the current user's membership.
    """

    def get_organization(self, obj):
        if isinstance(obj, Organization):
            return obj

        return getattr(obj, "organization", None)

    def get_membership(self, request, obj):
        organization = self.get_organization(obj)

        if organization is None or not request.user.is_authenticated:
            return None

        return Membership.objects.filter(
            user=request.user,
            organization=organization,
        ).first()


class IsOrganizationMember(OrganizationPermissionMixin, BasePermission):
    message = "You must be a member of this organization."

    def has_object_permission(self, request, view, obj):
        return self.get_membership(request, obj) is not None


class IsOrganizationOwner(OrganizationPermissionMixin, BasePermission):
    message = "Only the organization owner can perform this action."

    def has_object_permission(self, request, view, obj):
        membership = self.get_membership(request, obj)

        return (
            membership is not None
            and membership.role == Membership.Role.OWNER
        )


class IsOrganizationAdminOrOwner(
    OrganizationPermissionMixin,
    BasePermission,
):
    message = "Only an organization owner or admin can perform this action."

    def has_object_permission(self, request, view, obj):
        membership = self.get_membership(request, obj)

        return (
            membership is not None
            and membership.role in [
                Membership.Role.OWNER,
                Membership.Role.ADMIN,
            ]
        )


class IsInvitationRecipient(BasePermission):
    message = "This invitation does not belong to your account."

    def has_object_permission(self, request, view, obj):
        if not isinstance(obj, Invitation):
            return False

        return (
            request.user.is_authenticated
            and request.user.email.casefold() == obj.email.casefold()
        )
