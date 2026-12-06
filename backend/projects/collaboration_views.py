
from pathlib import Path

from django.core import signing
from django.db import transaction
from django.http import FileResponse, Http404
from django.shortcuts import get_object_or_404

from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Membership

from .event_service import record_project_event
from .models import (
    Notification,
    Project,
    ProjectActivity,
    Task,
    TaskAttachment,
    TaskComment,
)
from .serializers import (
    NotificationSerializer,
    ProjectActivitySerializer,
    TaskAttachmentSerializer,
    TaskCommentSerializer,
)
from .permissions import (
    can_view_project,
    get_user_membership,
    is_owner_or_admin,
)
from .views import (
    get_project_for_user,
    task_access_denied,
    schedule_project_event,
)


# ============================================================
# SHARED HELPERS
# ============================================================

MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024

ALLOWED_ATTACHMENT_EXTENSIONS = {
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".txt",
    ".csv",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".ppt",
    ".pptx",
    ".zip",
}


def get_task_for_user(user, task_id):
    task = get_object_or_404(
        Task.objects.select_related(
            "project__organization",
            "assignee__user",
        ),
        pk=task_id,
    )

    project = get_project_for_user(
        user,
        task.project_id,
    )

    if project is None:
        return None

    return task


def get_current_membership(user, project):
    membership = get_user_membership(
        user,
        project.organization,
    )

    if membership is None:
        return None

    if not project.members.filter(pk=membership.pk).exists():
        return None

    return membership


def validate_attachment(uploaded_file):
    if uploaded_file.size <= 0:
        return "Empty files cannot be uploaded."

    if uploaded_file.size > MAX_ATTACHMENT_SIZE:
        return "Files cannot be larger than 10 MB."

    extension = Path(uploaded_file.name).suffix.lower()

    if extension not in ALLOWED_ATTACHMENT_EXTENSIONS:
        return "This file type is not allowed."

    return None


# ============================================================
# TASK COMMENTS AND @MENTIONS
# ============================================================

class TaskCommentListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, task_id):
        task = get_task_for_user(
            request.user,
            task_id,
        )

        if task is None:
            return task_access_denied()

        comments = TaskComment.objects.filter(
            task=task,
        ).select_related(
            "author__user",
            "author__organization",
        ).prefetch_related(
            "mentions__membership__user",
        )

        serializer = TaskCommentSerializer(
            comments,
            many=True,
            context={
                "task": task,
                "request": request,
            },
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request, task_id):
        task = get_task_for_user(
            request.user,
            task_id,
        )

        if task is None:
            return task_access_denied()

        membership = get_current_membership(
            request.user,
            task.project,
        )

        if membership is None:
            return task_access_denied()

        serializer = TaskCommentSerializer(
            data=request.data,
            context={
                "task": task,
                "request": request,
            },
        )

        serializer.is_valid(raise_exception=True)

        comment = serializer.save()

        mentioned_ids = set(
            comment.mentions.values_list(
                "membership_id",
                flat=True,
            )
        )

        notifications = []

        for mention in comment.mentions.select_related(
            "membership",
        ):
            if mention.membership_id == membership.id:
                continue

            notifications.append({
                "recipient": mention.membership,
                "notification_type": Notification.Type.TASK_MENTION,
                "message": (
                    f"{request.user.username} mentioned you "
                    f"in a comment on '{task.title}'."
                ),
            })

        if (
            task.assignee_id
            and task.assignee_id != membership.id
            and task.assignee_id not in mentioned_ids
        ):
            notifications.append({
                "recipient": task.assignee,
                "notification_type": Notification.Type.TASK_COMMENT,
                "message": (
                    f"{request.user.username} commented "
                    f"on '{task.title}'."
                ),
            })

        record_project_event(
            project=task.project,
            task=task,
            actor=membership,
            action=ProjectActivity.Action.COMMENT_ADDED,
            description=(
                f'{request.user.username} commented on "{task.title}"'
            ),
            metadata={"comment_id": comment.id},
            notifications=notifications,
        )

        comment_data = TaskCommentSerializer(
            comment,
            context={
                "task": task,
                "request": request,
            },
        ).data

        schedule_project_event(
            task.project_id,
            {
                "type": "task.comment_created",
                "project_id": task.project_id,
                "task_id": task.id,
                "comment": comment_data,
            },
        )

        return Response(
            comment_data,
            status=status.HTTP_201_CREATED,
        )


class TaskCommentDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def delete(self, request, comment_id):
        comment = get_object_or_404(
            TaskComment.objects.select_related(
                "task__project__organization",
                "author",
            ),
            pk=comment_id,
        )

        project = get_project_for_user(
            request.user,
            comment.task.project_id,
        )

        if project is None:
            return task_access_denied()

        membership = get_current_membership(
            request.user,
            project,
        )

        if membership is None:
            return task_access_denied()

        if (
            comment.author_id != membership.id
            and not is_owner_or_admin(membership)
        ):
            return Response(
                {"detail": "You cannot delete this comment."},
                status=status.HTTP_403_FORBIDDEN,
            )

        task_id = comment.task_id
        comment_id = comment.id
        project_id = project.id

        comment.delete()

        schedule_project_event(
            project_id,
            {
                "type": "task.comment_deleted",
                "project_id": project_id,
                "task_id": task_id,
                "comment_id": comment_id,
            },
        )

        return Response(
            {"detail": "Comment deleted successfully."},
            status=status.HTTP_200_OK,
        )


# ============================================================
# TASK ATTACHMENTS
# ============================================================

class TaskAttachmentListCreateView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request, task_id):
        task = get_task_for_user(
            request.user,
            task_id,
        )

        if task is None:
            return task_access_denied()

        attachments = TaskAttachment.objects.filter(
            task=task,
        ).select_related(
            "uploaded_by__user",
            "uploaded_by__organization",
        )

        serializer = TaskAttachmentSerializer(
            attachments,
            many=True,
            context={
                "task": task,
                "request": request,
            },
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request, task_id):
        task = get_task_for_user(
            request.user,
            task_id,
        )

        if task is None:
            return task_access_denied()

        membership = get_current_membership(
            request.user,
            task.project,
        )

        if membership is None:
            return task_access_denied()

        uploaded_file = request.FILES.get("file")

        if uploaded_file is None:
            return Response(
                {"file": "Please select a file to upload."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        error = validate_attachment(uploaded_file)

        if error:
            return Response(
                {"file": error},
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer = TaskAttachmentSerializer(
            data=request.data,
            context={
                "task": task,
                "request": request,
            },
        )

        serializer.is_valid(raise_exception=True)

        attachment = serializer.save()

        record_project_event(
            project=task.project,
            task=task,
            actor=membership,
            action=ProjectActivity.Action.ATTACHMENT_ADDED,
            description=(
                f'{request.user.username} uploaded '
                f'"{attachment.original_name}"'
            ),
            metadata={"attachment_id": attachment.id},
        )

        attachment_data = TaskAttachmentSerializer(
            attachment,
            context={
                "task": task,
                "request": request,
            },
        ).data

        schedule_project_event(
            task.project_id,
            {
                "type": "task.attachment_created",
                "project_id": task.project_id,
                "task_id": task.id,
                "attachment": attachment_data,
            },
        )

        return Response(
            attachment_data,
            status=status.HTTP_201_CREATED,
        )


class TaskAttachmentDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def delete(self, request, attachment_id):
        attachment = get_object_or_404(
            TaskAttachment.objects.select_related(
                "task__project__organization",
                "uploaded_by",
            ),
            pk=attachment_id,
        )

        project = get_project_for_user(
            request.user,
            attachment.task.project_id,
        )

        if project is None:
            return task_access_denied()

        membership = get_current_membership(
            request.user,
            project,
        )

        if membership is None:
            return task_access_denied()

        if (
            attachment.uploaded_by_id != membership.id
            and not is_owner_or_admin(membership)
        ):
            return Response(
                {"detail": "You cannot delete this attachment."},
                status=status.HTTP_403_FORBIDDEN,
            )

        task_id = attachment.task_id
        attachment_id = attachment.id
        project_id = project.id
        stored_file = attachment.file

        attachment.delete()

        if stored_file:
            transaction.on_commit(
                lambda: stored_file.delete(save=False)
            )

        schedule_project_event(
            project_id,
            {
                "type": "task.attachment_deleted",
                "project_id": project_id,
                "task_id": task_id,
                "attachment_id": attachment_id,
            },
        )

        return Response(
            {"detail": "Attachment deleted successfully."},
            status=status.HTTP_200_OK,
        )


class TaskAttachmentDownloadView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, attachment_id):
        attachment = get_object_or_404(
            TaskAttachment.objects.select_related(
                "task__project__organization",
            ),
            pk=attachment_id,
        )

        project = get_project_for_user(
            request.user,
            attachment.task.project_id,
        )

        if project is None:
            return task_access_denied()

        if not attachment.file:
            raise Http404("File not found.")

        try:
            file_handle = attachment.file.open("rb")
        except (FileNotFoundError, OSError):
            raise Http404("File not found.")

        return FileResponse(
            file_handle,
            as_attachment=True,
            filename=attachment.original_name,
        )


# ============================================================
# PROJECT ACTIVITY FEED
# ============================================================

class ProjectActivityListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, project_id):
        project = get_project_for_user(
            request.user,
            project_id,
        )

        if project is None:
            return Response(
                {"detail": "You do not have access to this project."},
                status=status.HTTP_403_FORBIDDEN,
            )

        activities = ProjectActivity.objects.filter(
            project=project,
        ).select_related(
            "actor__user",
            "actor__organization",
            "task",
        )

        serializer = ProjectActivitySerializer(
            activities,
            many=True,
        )

        return Response(serializer.data)


# ============================================================
# IN-APP NOTIFICATIONS
# ============================================================

class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        memberships = Membership.objects.filter(
            user=request.user,
        )

        notifications = Notification.objects.filter(
            recipient__in=memberships,
        ).select_related(
            "recipient",
            "actor__user",
            "project",
            "task",
        )

        unread_count = notifications.filter(
            is_read=False,
        ).count()

        unread_only = (
            request.query_params.get("unread_only", "").lower()
            == "true"
        )

        if unread_only:
            notifications = notifications.filter(
                is_read=False,
            )

        serializer = NotificationSerializer(
            notifications,
            many=True,
        )

        return Response({
            "unread_count": unread_count,
            "notifications": serializer.data,
        })


class NotificationDetailView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def patch(self, request, notification_id):
        notification = get_object_or_404(
            Notification.objects.select_for_update().select_related(
                "recipient__user",
            ),
            pk=notification_id,
            recipient__user=request.user,
        )

        is_read = request.data.get("is_read")

        if not isinstance(is_read, bool):
            return Response(
                {"is_read": "A true or false value is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        notification.is_read = is_read
        notification.save(update_fields=["is_read"])

        return Response(
            NotificationSerializer(notification).data,
            status=status.HTTP_200_OK,
        )


class NotificationMarkAllReadView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        memberships = Membership.objects.filter(
            user=request.user,
        )

        updated_count = Notification.objects.filter(
            recipient__in=memberships,
            is_read=False,
        ).update(is_read=True)

        return Response({
            "detail": "Notifications marked as read.",
            "updated_count": updated_count,
        })


# ============================================================
# PROJECT WEBSOCKET AUTHENTICATION
# ============================================================

class ProjectWebSocketTicketView(APIView):
    """
    Issues a short-lived, project-specific WebSocket ticket.

    The request is authenticated using the existing HttpOnly
    JWT cookie through CookieJWTAuthentication.

    The ticket is signed by Django and expires after 45 seconds.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, project_id):
        project = get_object_or_404(
            Project.objects.select_related("organization"),
            pk=project_id,
        )

        if not can_view_project(request.user, project):
            return Response(
                {
                    "detail": (
                        "You do not have access to this project."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        ticket = signing.dumps(
            {
                "user_id": request.user.pk,
                "project_id": project.pk,
            },
            salt="planora.project.websocket",
        )

        return Response(
            {
                "ticket": ticket,
                "expires_in": 45,
            },
            status=status.HTTP_200_OK,
        )
