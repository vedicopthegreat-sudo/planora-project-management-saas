
from django.contrib.auth import get_user_model
from django.utils import timezone

from rest_framework import serializers

from .models import Organization, Membership, Invitation


User = get_user_model()


class OrganizationSerializer(serializers.ModelSerializer):
    created_by = serializers.ReadOnlyField(source="created_by.id")

    class Meta:
        model = Organization
        fields = [
            "id",
            "name",
            "slug",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate_slug(self, value):
        queryset = Organization.objects.filter(slug__iexact=value)

        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)

        if queryset.exists():
            raise serializers.ValidationError(
                "An organization with this slug already exists."
            )

        return value


class MembershipSerializer(serializers.ModelSerializer):
    username = serializers.ReadOnlyField(source="user.username")
    email = serializers.ReadOnlyField(source="user.email")

    class Meta:
        model = Membership
        fields = [
            "id",
            "user",
            "username",
            "email",
            "organization",
            "role",
            "joined_at",
        ]
        read_only_fields = [
            "id",
            "user",
            "organization",
            "joined_at",
        ]


class InvitationSerializer(serializers.ModelSerializer):
    invited_by = serializers.ReadOnlyField(source="invited_by.id")
    organization_name = serializers.ReadOnlyField(
        source="organization.name"
    )

    class Meta:
        model = Invitation
        fields = [
            "id",
            "organization",
            "organization_name",
            "email",
            "role",
            "invited_by",
            "token",
            "status",
            "created_at",
            "expires_at",
            "accepted_at",
        ]
        read_only_fields = [
            "id",
            "organization",
            "invited_by",
            "token",
            "status",
            "created_at",
            "expires_at",
            "accepted_at",
        ]

    def validate_email(self, value):
        return value.strip().lower()

    def validate(self, attrs):
        organization = self.context.get("organization")
        email = attrs.get("email", "").strip().lower()

        if organization and Membership.objects.filter(
            organization=organization,
            user__email__iexact=email,
        ).exists():
            raise serializers.ValidationError(
                {"email": "This user is already a member."}
            )

        if organization and Invitation.objects.filter(
            organization=organization,
            email__iexact=email,
            status=Invitation.Status.PENDING,
            expires_at__gt=timezone.now(),
        ).exists():
            raise serializers.ValidationError(
                {"email": "A pending invitation already exists."}
            )

        return attrs
