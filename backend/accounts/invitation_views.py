
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from .models import Organization, Membership, Invitation
from .organization_serializers import InvitationSerializer
from .email_utils import send_organization_invitation_email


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


def expire_pending_invitations(organization):
    """
    Mark expired pending invitations for an organization
    as EXPIRED.
    """
    Invitation.objects.filter(
        organization=organization,
        status=Invitation.Status.PENDING,
        expires_at__lte=timezone.now(),
    ).update(status=Invitation.Status.EXPIRED)


def invitation_belongs_to_user(invitation, user):
    """
    Only the account matching the invited email can
    accept or decline an invitation.
    """
    user_email = (user.email or "").strip().casefold()
    invitation_email = invitation.email.strip().casefold()

    return bool(user_email) and user_email == invitation_email


class OrganizationInvitationListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        organization = get_object_or_404(
            Organization,
            pk=pk,
        )

        membership = get_membership(
            request.user,
            organization,
        )

        if not has_admin_access(membership):
            return Response(
                {
                    "detail": (
                        "Only the owner or an admin can "
                        "view invitations."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        expire_pending_invitations(organization)

        invitations = Invitation.objects.filter(
            organization=organization
        ).select_related(
            "invited_by",
            "accepted_by",
        ).order_by("-created_at")

        serializer = InvitationSerializer(
            invitations,
            many=True,
        )

        return Response(serializer.data)

    def post(self, request, pk):
        # Create and save the invitation inside a transaction.
        # The transaction finishes before the email is sent.
        with transaction.atomic():
            organization = get_object_or_404(
                Organization.objects.select_for_update(),
                pk=pk,
            )

            membership = get_membership(
                request.user,
                organization,
            )

            if not has_admin_access(membership):
                return Response(
                    {
                        "detail": (
                            "Only the owner or an admin can "
                            "invite members."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            expire_pending_invitations(organization)

            serializer = InvitationSerializer(
                data=request.data,
                context={
                    "organization": organization,
                },
            )

            serializer.is_valid(raise_exception=True)

            invited_role = serializer.validated_data.get(
                "role",
                Membership.Role.MEMBER,
            )

            if (
                membership.role == Membership.Role.ADMIN
                and invited_role != Membership.Role.MEMBER
            ):
                return Response(
                    {
                        "detail": (
                            "Admins can only invite members, "
                            "not other admins."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            invitation = serializer.save(
                organization=organization,
                invited_by=request.user,
            )

        # The database transaction has committed here.
        # Send the email only after the invitation is saved.
        email_status = send_organization_invitation_email(
            invitation
        )

        if email_status == "logged_to_console":
            message = (
                "Invitation created. Email content was printed "
                "in the Django terminal (development mode)."
            )
        elif email_status == "accepted_by_email_server":
            message = (
                "Invitation created and email accepted "
                "by the email server."
            )
        else:
            message = (
                "Invitation created, but the email could not "
                "be sent. The invitation is saved."
            )

        return Response(
            {
                "message": message,
                "email_status": email_status,
                "invitation": InvitationSerializer(
                    invitation
                ).data,
            },
            status=status.HTTP_201_CREATED,
        )


class MyInvitationsView(APIView):
    """
    Return pending invitations addressed to the
    authenticated user's email address.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        email = (request.user.email or "").strip()

        if not email:
            return Response(
                {
                    "detail": (
                        "Your account does not have an email address."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Expire invitations that are past their expiry date.
        Invitation.objects.filter(
            email__iexact=email,
            status=Invitation.Status.PENDING,
            expires_at__lte=timezone.now(),
        ).update(status=Invitation.Status.EXPIRED)

        invitations = Invitation.objects.filter(
            email__iexact=email,
            status=Invitation.Status.PENDING,
            expires_at__gt=timezone.now(),
        ).select_related(
            "organization",
            "invited_by",
        ).order_by("-created_at")

        serializer = InvitationSerializer(
            invitations,
            many=True,
        )

        return Response(serializer.data)


class AcceptInvitationView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, token):
        invitation = get_object_or_404(
            Invitation.objects.select_for_update().select_related(
                "organization"
            ),
            token=token,
        )

        if not invitation_belongs_to_user(
            invitation,
            request.user,
        ):
            return Response(
                {
                    "detail": (
                        "This invitation was sent to a "
                        "different email address."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if invitation.status != Invitation.Status.PENDING:
            return Response(
                {
                    "detail": (
                        "This invitation is no longer pending."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if invitation.expires_at <= timezone.now():
            invitation.status = Invitation.Status.EXPIRED
            invitation.save(update_fields=["status"])

            return Response(
                {"detail": "This invitation has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        existing_membership = Membership.objects.filter(
            user=request.user,
            organization=invitation.organization,
        ).exists()

        if existing_membership:
            return Response(
                {
                    "detail": (
                        "You are already a member of this organization."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        Membership.objects.create(
            user=request.user,
            organization=invitation.organization,
            role=invitation.role,
        )

        invitation.status = Invitation.Status.ACCEPTED
        invitation.accepted_by = request.user
        invitation.accepted_at = timezone.now()

        invitation.save(
            update_fields=[
                "status",
                "accepted_by",
                "accepted_at",
            ]
        )

        return Response(
            {
                "detail": (
                    "You have joined the organization successfully."
                )
            },
            status=status.HTTP_200_OK,
        )


class DeclineInvitationView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, token):
        invitation = get_object_or_404(
            Invitation.objects.select_for_update(),
            token=token,
        )

        if not invitation_belongs_to_user(
            invitation,
            request.user,
        ):
            return Response(
                {
                    "detail": (
                        "This invitation was sent to a "
                        "different email address."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if invitation.status != Invitation.Status.PENDING:
            return Response(
                {
                    "detail": (
                        "This invitation is no longer pending."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if invitation.expires_at <= timezone.now():
            invitation.status = Invitation.Status.EXPIRED
            invitation.save(update_fields=["status"])

            return Response(
                {"detail": "This invitation has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        invitation.status = Invitation.Status.DECLINED
        invitation.save(update_fields=["status"])

        return Response(
            {
                "detail": "Invitation declined successfully."
            },
            status=status.HTTP_200_OK,
        )


class CancelInvitationView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def delete(self, request, pk, invitation_id):
        organization = get_object_or_404(
            Organization,
            pk=pk,
        )

        membership = get_membership(
            request.user,
            organization,
        )

        if not has_admin_access(membership):
            return Response(
                {
                    "detail": (
                        "Only the owner or an admin can "
                        "cancel invitations."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        invitation = get_object_or_404(
            Invitation.objects.select_for_update(),
            pk=invitation_id,
            organization=organization,
        )

        if invitation.status != Invitation.Status.PENDING:
            return Response(
                {
                    "detail": (
                        "Only pending invitations can be cancelled."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        invitation.status = Invitation.Status.CANCELLED
        invitation.save(update_fields=["status"])

        return Response(
            {
                "detail": "Invitation cancelled successfully."
            },
            status=status.HTTP_200_OK,
        )


class TransferOrganizationOwnershipView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        organization = get_object_or_404(
            Organization.objects.select_for_update(),
            pk=pk,
        )

        current_membership = get_object_or_404(
            Membership.objects.select_for_update(),
            user=request.user,
            organization=organization,
        )

        if current_membership.role != Membership.Role.OWNER:
            return Response(
                {
                    "detail": (
                        "Only the current owner can "
                        "transfer ownership."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        new_owner_id = request.data.get("user_id")

        if (
            isinstance(new_owner_id, bool)
            or not str(new_owner_id).isdigit()
            or int(new_owner_id) <= 0
        ):
            return Response(
                {
                    "detail": (
                        "Please provide a valid user_id "
                        "for the new owner."
                    )
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        new_owner = get_object_or_404(
            Membership.objects.select_for_update(),
            organization=organization,
            user_id=int(new_owner_id),
        )

        if new_owner.user_id == request.user.id:
            return Response(
                {"detail": "You are already the owner."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Transfer the owner role while respecting the
        # database constraint allowing only one owner.
        current_membership.role = Membership.Role.ADMIN
        current_membership.save(update_fields=["role"])

        new_owner.role = Membership.Role.OWNER
        new_owner.save(update_fields=["role"])

        return Response(
            {
                "detail": (
                    "Organization ownership transferred successfully."
                )
            },
            status=status.HTTP_200_OK,
        )
