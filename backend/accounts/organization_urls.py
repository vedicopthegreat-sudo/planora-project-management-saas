
from django.urls import path

from .organization_views import (
    OrganizationListCreateView,
    OrganizationDetailView,
    OrganizationMemberListView,
    OrganizationMemberDetailView,
)

from .invitation_views import (
    OrganizationInvitationListCreateView,
    MyInvitationsView,
    AcceptInvitationView,
    DeclineInvitationView,
    CancelInvitationView,
    TransferOrganizationOwnershipView,
)


urlpatterns = [
    # Organization management
    path(
        "",
        OrganizationListCreateView.as_view(),
        name="organization-list-create",
    ),
    path(
        "<int:pk>/",
        OrganizationDetailView.as_view(),
        name="organization-detail",
    ),

    # Organization members
    path(
        "<int:pk>/members/",
        OrganizationMemberListView.as_view(),
        name="organization-members",
    ),
    path(
        "<int:pk>/members/<int:user_id>/",
        OrganizationMemberDetailView.as_view(),
        name="organization-member-detail",
    ),

    # Organization invitations
    path(
        "<int:pk>/invitations/",
        OrganizationInvitationListCreateView.as_view(),
        name="organization-invitations",
    ),
    path(
        "<int:pk>/invitations/<int:invitation_id>/",
        CancelInvitationView.as_view(),
        name="cancel-organization-invitation",
    ),

    # Incoming invitations for the authenticated user
    path(
        "my-invitations/",
        MyInvitationsView.as_view(),
        name="my-invitations",
    ),

    # Accept or decline invitations
    path(
        "invitations/<uuid:token>/accept/",
        AcceptInvitationView.as_view(),
        name="accept-invitation",
    ),
    path(
        "invitations/<uuid:token>/decline/",
        DeclineInvitationView.as_view(),
        name="decline-invitation",
    ),

    # Ownership transfer
    path(
        "<int:pk>/transfer-ownership/",
        TransferOrganizationOwnershipView.as_view(),
        name="transfer-organization-ownership",
    ),
]
