
import logging

from django.db import transaction

from .models import Notification, ProjectActivity
from .realtime import broadcast_project_event
from .serializers import (
    NotificationSerializer,
    ProjectActivitySerializer,
)
from .tasks import send_notification_email


logger = logging.getLogger(__name__)


def queue_notification_email(notification_id):
    """
    Queue email delivery after the database transaction commits.

    Email queue failures must not undo an already-created
    in-app notification.
    """

    try:
        send_notification_email.delay(notification_id)
    except Exception:
        logger.exception(
            "Could not queue email for notification %s.",
            notification_id,
        )


@transaction.atomic
def record_project_event(
    *,
    project,
    actor,
    action,
    description,
    task=None,
    metadata=None,
    notifications=None,
):
    """
    Create one activity record and any requested notifications.

    Each notification is saved in the database, its email is
    queued after commit, and a minimal WebSocket event is sent
    to the project's connected clients.

    Expected notification format:

    {
        "recipient": membership,
        "notification_type": Notification.Type.TASK_COMMENT,
        "message": "A teammate commented on your task.",
    }
    """

    activity = ProjectActivity(
        project=project,
        task=task,
        actor=actor,
        action=action,
        description=description,
        metadata=metadata or {},
    )

    activity.full_clean()
    activity.save()

    activity_data = ProjectActivitySerializer(activity).data

    broadcast_project_event(
        project.id,
        {
            "type": "activity.created",
            "project_id": project.id,
            "activity": activity_data,
        },
    )

    created_notifications = []
    seen_recipients = set()

    for item in notifications or []:
        recipient = item["recipient"]
        notification_type = item["notification_type"]
        message = item["message"]

        # Never notify the person who performed the action.
        if actor and recipient.pk == actor.pk:
            continue

        # Avoid duplicate notifications of the same type
        # for the same recipient within one event.
        duplicate_key = (
            recipient.pk,
            notification_type,
        )

        if duplicate_key in seen_recipients:
            continue

        seen_recipients.add(duplicate_key)

        notification = Notification(
            recipient=recipient,
            actor=actor,
            project=project,
            task=task,
            notification_type=notification_type,
            message=message,
        )

        notification.full_clean()
        notification.save()

        created_notifications.append(notification)

        # The Celery task checks whether this notification type
        # is eligible for email before sending anything.
        transaction.on_commit(
            lambda notification_id=notification.pk:
                queue_notification_email(notification_id)
        )

        # Do not expose the notification message or recipient
        # details to every connected project member.
        broadcast_project_event(
            project.id,
            {
                "type": "notification.created",
                "project_id": project.id,
                "notification_id": notification.id,
                "recipient_id": recipient.id,
            },
        )

    return activity, created_notifications
