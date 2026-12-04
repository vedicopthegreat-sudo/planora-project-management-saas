
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth.models import AnonymousUser

from .models import Project
from .permissions import can_view_project


@database_sync_to_async
def get_authorized_project(user, project_id):
    """
    Verify that the authenticated user can view this project
    using Planora's existing permission rules.
    """

    if not user or isinstance(user, AnonymousUser):
        return False

    if not user.is_authenticated or not user.is_active:
        return False

    try:
        project = Project.objects.select_related(
            "organization"
        ).get(pk=project_id)
    except Project.DoesNotExist:
        return False

    return can_view_project(user, project)


class ProjectConsumer(AsyncJsonWebsocketConsumer):
    """
    Authenticated WebSocket connection for project updates.
    """

    async def connect(self):
        self.project_id = self.scope["url_route"]["kwargs"][
            "project_id"
        ]

        user = self.scope.get("user", AnonymousUser())

        authorized = await get_authorized_project(
            user,
            self.project_id,
        )

        if not authorized:
            await self.close(code=4403)
            return

        self.group_name = f"project_{self.project_id}"

        await self.channel_layer.group_add(
            self.group_name,
            self.channel_name,
        )

        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(
                self.group_name,
                self.channel_name,
            )

    async def receive_json(self, content, **kwargs):
        """
        Clients cannot publish task updates directly.
        """

        if content.get("type") == "ping":
            await self.send_json({
                "type": "pong",
            })

    async def project_update(self, event):
        """
        Deliver trusted backend-generated project events.
        """

        await self.send_json(event["data"])
