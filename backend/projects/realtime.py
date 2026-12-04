
import logging

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import transaction


logger = logging.getLogger(__name__)


def broadcast_project_event(project_id, event_data):
    """
    Broadcast an event to everyone connected to a project's
    WebSocket group, after the database transaction commits.
    """

    group_name = f"project_{project_id}"

    def send_event():
        channel_layer = get_channel_layer()

        if channel_layer is None:
            logger.warning(
                "Cannot broadcast project event: "
                "no channel layer is configured."
            )
            return

        try:
            async_to_sync(channel_layer.group_send)(
                group_name,
                {
                    "type": "project.update",
                    "data": event_data,
                },
            )
        except Exception:
            logger.exception(
                "Failed to broadcast event for project %s.",
                project_id,
            )

    transaction.on_commit(send_event)
