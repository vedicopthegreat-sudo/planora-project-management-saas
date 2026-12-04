
from django.db import transaction
from django.shortcuts import get_object_or_404

from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from .models import Organization, Membership
from .organization_serializers import (
    OrganizationSerializer,
    MembershipSerializer,
)


def get_membership(user, organization):
    return Membership.objects.filter(
        user=user,
        organization=organization,
    ).first()


def has_admin_access(membership):
    return (
        membership is not None
        and membership.role in [
            Membership.Role.OWNER,
            Membership.Role.ADMIN,
        ]
    )


class OrganizationListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        organizations = Organization.objects.filter(
            memberships__user=request.user
        ).distinct().order_by("-created_at")

        serializer = OrganizationSerializer(
            organizations,
            many=True,
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        serializer = OrganizationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        organization = serializer.save(created_by=request.user)

        Membership.objects.create(
            user=request.user,
            organization=organization,
            role=Membership.Role.OWNER,
        )

        return Response(
            OrganizationSerializer(organization).data,
            status=status.HTTP_201_CREATED,
        )


class OrganizationDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_organization(self, pk):
        return get_object_or_404(Organization, pk=pk)

    def get(self, request, pk):
        organization = self.get_organization(pk)

        membership = get_membership(request.user, organization)

        if membership is None:
            return Response(
                {"detail": "You are not a member of this organization."},
                status=status.HTTP_403_FORBIDDEN,
            )

        return Response(OrganizationSerializer(organization).data)

    def patch(self, request, pk):
        organization = self.get_organization(pk)
        membership = get_membership(request.user, organization)

        if not has_admin_access(membership):
            return Response(
                {"detail": "Only the owner or an admin can update this organization."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = OrganizationSerializer(
            organization,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(serializer.data)

    def delete(self, request, pk):
        organization = self.get_organization(pk)
        membership = get_membership(request.user, organization)

        if (
            membership is None
            or membership.role != Membership.Role.OWNER
        ):
            return Response(
                {"detail": "Only the organization owner can delete this organization."},
                status=status.HTTP_403_FORBIDDEN,
            )

        organization.delete()

        return Response(
            {"detail": "Organization deleted successfully."},
            status=status.HTTP_200_OK,
        )


class OrganizationMemberListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        organization = get_object_or_404(Organization, pk=pk)

        membership = get_membership(request.user, organization)

        if membership is None:
            return Response(
                {"detail": "You are not a member of this organization."},
                status=status.HTTP_403_FORBIDDEN,
            )

        members = Membership.objects.filter(
            organization=organization
        ).select_related("user").order_by("joined_at")

        serializer = MembershipSerializer(members, many=True)

        return Response(serializer.data)


class OrganizationMemberDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk, user_id):
        organization = get_object_or_404(Organization, pk=pk)

        current_membership = get_membership(
            request.user,
            organization,
        )

        if not has_admin_access(current_membership):
            return Response(
                {"detail": "Only the owner or an admin can manage member roles."},
                status=status.HTTP_403_FORBIDDEN,
            )

        target_membership = get_object_or_404(
            Membership,
            organization=organization,
            user_id=user_id,
        )

        if target_membership.role == Membership.Role.OWNER:
            return Response(
                {"detail": "The owner role cannot be changed here. Use ownership transfer instead."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if (
            current_membership.role == Membership.Role.ADMIN
            and target_membership.role == Membership.Role.ADMIN
        ):
            return Response(
                {"detail": "Admins cannot change another admin's role."},
                status=status.HTTP_403_FORBIDDEN,
            )

        new_role = request.data.get("role")

        allowed_roles = [
            Membership.Role.ADMIN,
            Membership.Role.MEMBER,
        ]

        if new_role not in allowed_roles:
            return Response(
                {"detail": "Role must be ADMIN or MEMBER."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_membership.role = new_role
        target_membership.save(update_fields=["role"])

        return Response(MembershipSerializer(target_membership).data)

    def delete(self, request, pk, user_id):
        organization = get_object_or_404(Organization, pk=pk)

        current_membership = get_membership(
            request.user,
            organization,
        )

        if not has_admin_access(current_membership):
            return Response(
                {"detail": "Only the owner or an admin can remove members."},
                status=status.HTTP_403_FORBIDDEN,
            )

        target_membership = get_object_or_404(
            Membership,
            organization=organization,
            user_id=user_id,
        )

        if target_membership.role == Membership.Role.OWNER:
            return Response(
                {"detail": "The organization owner cannot be removed."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if (
            current_membership.role == Membership.Role.ADMIN
            and target_membership.role == Membership.Role.ADMIN
        ):
            return Response(
                {"detail": "Admins cannot remove another admin."},
                status=status.HTTP_403_FORBIDDEN,
            )

        target_membership.delete()

        return Response(
            {"detail": "Member removed successfully."},
            status=status.HTTP_200_OK,
        )
