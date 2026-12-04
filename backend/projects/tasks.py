
import logging

from celery import shared_task
from django.conf import settings
from django.core.mail import send_mail

from .models import Notification


logger = logging.getLogger(__name__)


# Only these notification types generate emails.
# Routine task updates should not flood inboxes.
EMAIL_NOTIFICATION_TYPES = {
    Notification.Type.TASK_ASSIGNED,
    Notification.Type.TASK_COMMENT,
    Notification.Type.TASK_MENTION,
    Notification.Type.TASK_DEADLINE,
    Notification.Type.PROJECT_UPDATE,
    Notification.Type.PROJECT_MEMBER_ADDED,
}


@shared_task(
    bind=True,
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_kwargs={"max_retries": 3},
)
def send_notification_email(self, notification_id):
    """
    Send an email for an eligible Planora notification.

    Celery receives only the notification ID, then retrieves
    the latest notification and recipient from the database.
    """

    try:
        notification = (
            Notification.objects
            .select_related(
                "recipient__user",
                "actor__user",
                "project",
                "task",
            )
            .get(pk=notification_id)
        )
    except Notification.DoesNotExist:
        logger.warning(
            "Email skipped: notification %s no longer exists.",
            notification_id,
        )
        return "Notification not found."

    if notification.notification_type not in EMAIL_NOTIFICATION_TYPES:
        logger.info(
            "Email skipped for notification %s: "
            "notification type %s is not email-enabled.",
            notification_id,
            notification.notification_type,
        )
        return "Email not required."

    recipient_email = notification.recipient.user.email

    if not recipient_email:
        logger.warning(
            "Email skipped: recipient for notification %s "
            "does not have an email address.",
            notification_id,
        )
        return "Recipient has no email address."

    actor_name = "A teammate"

    if notification.actor and notification.actor.user:
        actor_name = notification.actor.user.username

    subject_by_type = {
        Notification.Type.TASK_ASSIGNED:
            "You have been assigned a task",
        Notification.Type.TASK_COMMENT:
            "New comment on a task",
        Notification.Type.TASK_MENTION:
            "You were mentioned in a task",
        Notification.Type.TASK_DEADLINE:
            "Task deadline reminder",
        Notification.Type.PROJECT_UPDATE:
            "Project update",
        Notification.Type.PROJECT_MEMBER_ADDED:
            "You were added to a project",
    }

    subject = subject_by_type.get(
        notification.notification_type,
        "You have a new Planora notification",
    )

    frontend_url = getattr(
        settings,
        "FRONTEND_URL",
        "http://localhost:3000",
    ).rstrip("/")

    if notification.task_id:
        task_url = (
            f"{frontend_url}/organizations/"
            f"{notification.project.organization_id}/projects/"
            f"{notification.project_id}/tasks/"
            f"{notification.task_id}"
        )
    else:
        task_url = (
            f"{frontend_url}/organizations/"
            f"{notification.project.organization_id}/projects/"
            f"{notification.project_id}"
        )

    message = (
        f"Hello {notification.recipient.user.username},\n\n"
        f"{actor_name} triggered a notification in Planora.\n\n"
        f"{notification.message}\n\n"
        f"Project: {notification.project.name}\n"
    )

    if notification.task:
        message += f"Task: {notification.task.title}\n"

    message += (
        f"\nOpen Planora to view the details:\n"
        f"{task_url}\n\n"
        "Thank you,\n"
        "The Planora Team"
    )

    send_mail(
        subject=f"[Planora] {subject}",
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[recipient_email],
        fail_silently=False,
    )

    logger.info(
        "Notification email sent successfully. "
        "Notification ID: %s",
        notification_id,
    )

    return "Email sent successfully."
