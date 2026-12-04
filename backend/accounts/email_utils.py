
import logging

from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string


logger = logging.getLogger(__name__)


def send_organization_invitation_email(invitation):
    """
    Send an organization invitation email.

    Returns:
        "logged_to_console" if using Django's console backend.
        "accepted_by_email_server" if the SMTP backend accepts it.
        "failed" if delivery could not be submitted.
    """

    try:
        organization = invitation.organization
        inviter = invitation.invited_by

        inviter_name = (
            inviter.get_full_name().strip()
            or inviter.username
        )

        frontend_url = settings.FRONTEND_URL.rstrip("/")
        invitation_url = (
            f"{frontend_url}/invitations/{invitation.token}"
        )

        context = {
            "organization_name": organization.name,
            "inviter_name": inviter_name,
            "inviter_email": inviter.email,
            "recipient_email": invitation.email,
            "role": invitation.get_role_display(),
            "invitation_url": invitation_url,
            "expires_at": invitation.expires_at,
        }

        subject = (
            f"You've been invited to join {organization.name} on Planora"
        )

        text_content = render_to_string(
            "accounts/emails/organization_invitation.txt",
            context,
        )

        html_content = render_to_string(
            "accounts/emails/organization_invitation.html",
            context,
        )

        email = EmailMultiAlternatives(
            subject=subject,
            body=text_content,
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=[invitation.email],
        )

        email.attach_alternative(html_content, "text/html")

        sent_count = email.send(fail_silently=False)

        if sent_count != 1:
            logger.error(
                "Invitation email was not accepted for invitation %s",
                invitation.pk,
            )
            return "failed"

        backend = settings.EMAIL_BACKEND

        if backend.endswith("console.EmailBackend"):
            return "logged_to_console"

        return "accepted_by_email_server"

    except Exception:
        logger.exception(
            "Failed to send organization invitation email. "
            "Invitation ID: %s",
            invitation.pk,
        )
        return "failed"
