
from django.db import transaction
from django.shortcuts import get_object_or_404

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Organization, Membership

from .models import (
    Notification,
    Project,
    ProjectActivity,
    Task,
    TaskAttachment,
)
from .serializers import (
    NotificationSerializer,
    ProjectActivitySerializer,
    ProjectMemberSerializer,
    ProjectSerializer,
    TaskAttachmentSerializer,
    TaskCommentSerializer,
    TaskSerializer,
)
from .permissions import (
    get_user_membership,
    is_owner_or_admin,
    can_view_project,
    can_manage_project,
)
from .realtime import broadcast_project_event
from .event_service import record_project_event


# ============================================================
# SHARED HELPERS
# ============================================================

def get_project_for_user(user, project_id):
    project = get_object_or_404(
        Project.objects.select_related(
            "organization",
        ).prefetch_related("members"),
        pk=project_id,
    )

    if not can_view_project(user, project):
        return None

    return project


def get_task_for_user(user, task_id):
    task = get_object_or_404(
        Task.objects.select_related(
            "project__organization",
            "assignee__user",
            "created_by",
        ),
        pk=task_id,
    )

    if not can_view_project(user, task.project):
        return None

    return task


def get_actor_membership(user, project):
    membership = get_user_membership(
        user,
        project.organization,
    )

    if membership is None:
        return None

    if not project.members.filter(pk=membership.pk).exists():
        return None

    return membership


def can_manage_tasks(user, project):
    membership = get_user_membership(
        user,
        project.organization,
    )

    return (
        is_owner_or_admin(membership)
        or project.members.filter(user=user).exists()
    )


def can_edit_task(user, task):
    return can_manage_tasks(user, task.project)


def can_delete_task(user, task):
    membership = get_user_membership(
        user,
        task.project.organization,
    )

    return (
        is_owner_or_admin(membership)
        or task.created_by_id == user.id
    )


def project_access_denied():
    return Response(
        {"detail": "You do not have access to this project."},
        status=status.HTTP_403_FORBIDDEN,
    )


def task_access_denied():
    return Response(
        {"detail": "You do not have access to this task."},
        status=status.HTTP_403_FORBIDDEN,
    )


def schedule_project_event(project_id, event_data):
    broadcast_project_event(project_id, event_data)


def get_task_assignment_notifications(task, actor):
    """
    Build an assignment notification for the new assignee.
    The event service excludes the actor automatically too.
    """
    if (
        task.assignee_id
        and task.assignee_id != getattr(actor, "pk", None)
    ):
        return [{
            "recipient": task.assignee,
            "notification_type": Notification.Type.TASK_ASSIGNED,
            "message": (
                f"You were assigned to task '{task.title}'."
            ),
        }]

    return []


# ============================================================
# ORGANIZATION PROJECT LIST AND CREATION
# ============================================================

class OrganizationProjectListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, organization_id):
        organization = get_object_or_404(
            Organization,
            pk=organization_id,
        )

        membership = get_user_membership(
            request.user,
            organization,
        )

        if membership is None:
            return Response(
                {"detail": "You are not a member of this organization."},
                status=status.HTTP_403_FORBIDDEN,
            )

        projects = Project.objects.filter(
            organization=organization,
        ).select_related(
            "created_by",
        ).prefetch_related(
            "members__user",
        )

        if not is_owner_or_admin(membership):
            projects = projects.filter(members=membership)

        serializer = ProjectSerializer(
            projects.distinct(),
            many=True,
            context={"organization": organization},
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request, organization_id):
        organization = get_object_or_404(
            Organization.objects.select_for_update(),
            pk=organization_id,
        )

        membership = get_user_membership(
            request.user,
            organization,
        )

        if not is_owner_or_admin(membership):
            return Response(
                {
                    "detail": (
                        "Only organization owners and admins "
                        "can create projects."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = ProjectSerializer(
            data=request.data,
            context={"organization": organization},
        )

        serializer.is_valid(raise_exception=True)

        project = serializer.save(
            organization=organization,
            created_by=request.user,
        )

        project.members.add(membership)

        record_project_event(
            project=project,
            actor=membership,
            action=ProjectActivity.Action.PROJECT_CREATED,
            description=(
                f"{request.user.username} created the project."
            ),
            metadata={"project_id": project.id},
        )

        schedule_project_event(
            project.id,
            {
                "type": "project.created",
                "project_id": project.id,
            },
        )

        return Response(
            ProjectSerializer(
                project,
                context={"organization": organization},
            ).data,
            status=status.HTTP_201_CREATED,
        )


# ============================================================
# PROJECT DETAILS, EDITING AND DELETION
# ============================================================

class ProjectDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, project_id):
        project = get_project_for_user(
            request.user,
            project_id,
        )

        if project is None:
            return project_access_denied()

        serializer = ProjectSerializer(project)

        return Response(serializer.data)

    @transaction.atomic
    def patch(self, request, project_id):
        project = get_object_or_404(
            Project.objects.select_for_update().select_related(
                "organization",
            ),
            pk=project_id,
        )

        if not can_manage_project(request.user, project):
            return Response(
                {
                    "detail": (
                        "Only organization owners and admins "
                        "can edit projects."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = ProjectSerializer(
            project,
            data=request.data,
            partial=True,
            context={"organization": project.organization},
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        actor = get_actor_membership(request.user, project)

        record_project_event(
            project=project,
            actor=actor,
            action=ProjectActivity.Action.PROJECT_UPDATED,
            description=(
                f"{request.user.username} updated the project."
            ),
            metadata={"project_id": project.id},
        )

        schedule_project_event(
            project.id,
            {
                "type": "project.updated",
                "project_id": project.id,
            },
        )

        return Response(serializer.data)

    @transaction.atomic
    def delete(self, request, project_id):
        project = get_object_or_404(
            Project.objects.select_for_update().select_related(
                "organization",
            ),
            pk=project_id,
        )

        membership = get_user_membership(
            request.user,
            project.organization,
        )

        if (
            membership is None
            or membership.role != Membership.Role.OWNER
        ):
            return Response(
                {
                    "detail": (
                        "Only the organization owner "
                        "can delete projects."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        project.delete()

        return Response(
            {"detail": "Project deleted successfully."},
            status=status.HTTP_200_OK,
        )


# ============================================================
# PROJECT MEMBER LIST
# ============================================================

class ProjectMemberListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, project_id):
        project = get_project_for_user(
            request.user,
            project_id,
        )

        if project is None:
            return project_access_denied()

        members = project.members.select_related(
            "user",
            "organization",
        ).order_by("joined_at")

        serializer = ProjectMemberSerializer(
            members,
            many=True,
        )

        return Response(serializer.data)


# ============================================================
# PROJECT TASK LIST AND CREATION
# ============================================================

class ProjectTaskListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, project_id):
        project = get_project_for_user(
            request.user,
            project_id,
        )

        if project is None:
            return project_access_denied()

        tasks = Task.objects.filter(
            project=project,
            parent__isnull=True,
        ).select_related(
            "assignee__user",
            "created_by",
        ).prefetch_related(
            "subtasks__assignee__user",
        )

        serializer = TaskSerializer(
            tasks,
            many=True,
            context={"project": project},
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request, project_id):
        project = get_project_for_user(
            request.user,
            project_id,
        )

        if project is None:
            return project_access_denied()

        if not can_manage_tasks(request.user, project):
            return Response(
                {"detail": "You cannot create tasks in this project."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = TaskSerializer(
            data=request.data,
            context={"project": project},
        )

        serializer.is_valid(raise_exception=True)

        task = serializer.save(
            project=project,
            created_by=request.user,
        )

        actor = get_actor_membership(request.user, project)

        record_project_event(
            project=project,
            task=task,
            actor=actor,
            action=ProjectActivity.Action.TASK_CREATED,
            description=(
                f"{request.user.username} created task "
                f"'{task.title}'."
            ),
            metadata={"task_id": task.id},
            notifications=get_task_assignment_notifications(
                task,
                actor,
            ),
        )

        task_data = TaskSerializer(
            task,
            context={"project": project},
        ).data

        schedule_project_event(
            project.id,
            {
                "type": "task.created",
                "project_id": project.id,
                "task_id": task.id,
                "task": task_data,
            },
        )

        return Response(
            task_data,
            status=status.HTTP_201_CREATED,
        )


# ============================================================
# INDIVIDUAL TASK DETAILS, EDITING AND DELETION
# ============================================================

class TaskDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_task(self, task_id):
        return get_object_or_404(
            Task.objects.select_related(
                "project__organization",
                "assignee__user",
                "created_by",
            ).prefetch_related(
                "subtasks__assignee__user",
            ),
            pk=task_id,
        )

    def get(self, request, task_id):
        task = self.get_task(task_id)

        if not can_view_project(request.user, task.project):
            return task_access_denied()

        serializer = TaskSerializer(
            task,
            context={"project": task.project},
        )

        return Response(serializer.data)

    @transaction.atomic
    def patch(self, request, task_id):
        task = get_object_or_404(
            Task.objects.select_for_update(of=("self",)).select_related(
                "project__organization",
                "assignee__user",
            ),
            pk=task_id,
        )

        if not can_view_project(request.user, task.project):
            return task_access_denied()

        if not can_edit_task(request.user, task):
            return Response(
                {"detail": "You cannot edit this task."},
                status=status.HTTP_403_FORBIDDEN,
            )

        previous_status = task.status
        previous_assignee_id = task.assignee_id

        serializer = TaskSerializer(
            task,
            data=request.data,
            partial=True,
            context={"project": task.project},
        )

        serializer.is_valid(raise_exception=True)
        updated_task = serializer.save()

        actor = get_actor_membership(
            request.user,
            updated_task.project,
        )

        status_changed = previous_status != updated_task.status
        assignee_changed = (
            previous_assignee_id != updated_task.assignee_id
        )

        # Record status changes.
        if status_changed:
            record_project_event(
                project=updated_task.project,
                task=updated_task,
                actor=actor,
                action=ProjectActivity.Action.TASK_STATUS_CHANGED,
                description=(
                    f"{request.user.username} changed "
                    f"'{updated_task.title}' from "
                    f"{previous_status} to {updated_task.status}."
                ),
                metadata={
                    "old_status": previous_status,
                    "new_status": updated_task.status,
                },
            )

        # Record assignment changes and notify the new assignee.
        if assignee_changed:
            record_project_event(
                project=updated_task.project,
                task=updated_task,
                actor=actor,
                action=ProjectActivity.Action.TASK_ASSIGNED,
                description=(
                    f"{request.user.username} changed "
                    f"the assignee of '{updated_task.title}'."
                ),
                metadata={
                    "old_assignee_id": previous_assignee_id,
                    "new_assignee_id": updated_task.assignee_id,
                },
                notifications=get_task_assignment_notifications(
                    updated_task,
                    actor,
                ),
            )

        # Record other task edits.
        if not status_changed and not assignee_changed:
            record_project_event(
                project=updated_task.project,
                task=updated_task,
                actor=actor,
                action=ProjectActivity.Action.TASK_UPDATED,
                description=(
                    f"{request.user.username} updated "
                    f"task '{updated_task.title}'."
                ),
            )

        task_data = TaskSerializer(
            updated_task,
            context={"project": updated_task.project},
        ).data

        event_type = "task.updated"

        if status_changed:
            event_type = "task.status_changed"
        elif assignee_changed:
            event_type = "task.assigned"

        schedule_project_event(
            updated_task.project_id,
            {
                "type": event_type,
                "project_id": updated_task.project_id,
                "task_id": updated_task.id,
                "old_status": previous_status,
                "new_status": updated_task.status,
                "old_assignee": previous_assignee_id,
                "new_assignee": updated_task.assignee_id,
                "task": task_data,
            },
        )

        return Response(task_data)

    @transaction.atomic
    def delete(self, request, task_id):
        task = get_object_or_404(
            Task.objects.select_for_update().select_related(
                "project__organization",
            ),
            pk=task_id,
        )

        if not can_view_project(request.user, task.project):
            return task_access_denied()

        if not can_delete_task(request.user, task):
            return Response(
                {"detail": "You cannot delete this task."},
                status=status.HTTP_403_FORBIDDEN,
            )

        project_id = task.project_id
        deleted_task_id = task.id
        actor = get_actor_membership(request.user, task.project)

        record_project_event(
            project=task.project,
            task=task,
            actor=actor,
            action=ProjectActivity.Action.TASK_DELETED,
            description=(
                f"{request.user.username} deleted "
                f"task '{task.title}'."
            ),
            metadata={"task_id": deleted_task_id},
        )

        task.delete()

        schedule_project_event(
            project_id,
            {
                "type": "task.deleted",
                "project_id": project_id,
                "task_id": deleted_task_id,
            },
        )

        return Response(
            {"detail": "Task deleted successfully."},
            status=status.HTTP_200_OK,
        )


# ============================================================
# PROJECT DASHBOARD
# ============================================================

class ProjectDashboardView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, organization_id):
        organization = get_object_or_404(
            Organization,
            pk=organization_id,
        )

        membership = get_user_membership(
            request.user,
            organization,
        )

        if membership is None:
            return Response(
                {"detail": "You are not a member of this organization."},
                status=status.HTTP_403_FORBIDDEN,
            )

        projects = Project.objects.filter(
            organization=organization,
        )

        if not is_owner_or_admin(membership):
            projects = projects.filter(members=membership)

        projects = projects.distinct()

        project_ids = projects.values_list("id", flat=True)

        tasks = Task.objects.filter(
            project_id__in=project_ids,
            parent__isnull=True,
        )

        data = {
            "total_projects": projects.count(),
            "planning_projects": projects.filter(
                status=Project.Status.PLANNING,
            ).count(),
            "active_projects": projects.filter(
                status=Project.Status.ACTIVE,
            ).count(),
            "on_hold_projects": projects.filter(
                status=Project.Status.ON_HOLD,
            ).count(),
            "completed_projects": projects.filter(
                status=Project.Status.COMPLETED,
            ).count(),
            "total_tasks": tasks.count(),
            "todo_tasks": tasks.filter(
                status=Task.Status.TODO,
            ).count(),
            "in_progress_tasks": tasks.filter(
                status=Task.Status.IN_PROGRESS,
            ).count(),
            "in_review_tasks": tasks.filter(
                status=Task.Status.IN_REVIEW,
            ).count(),
            "completed_tasks": tasks.filter(
                status=Task.Status.DONE,
            ).count(),
            "blocked_tasks": tasks.filter(
                status=Task.Status.BLOCKED,
            ).count(),
            "projects": ProjectSerializer(
                projects,
                many=True,
                context={"organization": organization},
            ).data,
        }

        return Response(data)


# ============================================================
# SUBTASK LIST AND CREATION
# ============================================================

class ProjectSubtaskListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get_parent(self, task_id):
        return get_object_or_404(
            Task.objects.select_related(
                "project__organization",
            ),
            pk=task_id,
        )

    def get(self, request, task_id):
        parent = self.get_parent(task_id)

        if not can_view_project(request.user, parent.project):
            return task_access_denied()

        subtasks = parent.subtasks.select_related(
            "assignee__user",
            "created_by",
        )

        serializer = TaskSerializer(
            subtasks,
            many=True,
            context={"project": parent.project},
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request, task_id):
        parent = self.get_parent(task_id)

        if not can_view_project(request.user, parent.project):
            return task_access_denied()

        if not can_manage_tasks(request.user, parent.project):
            return Response(
                {"detail": "You cannot create subtasks in this project."},
                status=status.HTTP_403_FORBIDDEN,
            )

        data = request.data.copy()
        data["parent"] = parent.pk

        serializer = TaskSerializer(
            data=data,
            context={"project": parent.project},
        )

        serializer.is_valid(raise_exception=True)

        subtask = serializer.save(
            project=parent.project,
            created_by=request.user,
        )

        actor = get_actor_membership(
            request.user,
            parent.project,
        )

        record_project_event(
            project=parent.project,
            task=subtask,
            actor=actor,
            action=ProjectActivity.Action.TASK_CREATED,
            description=(
                f"{request.user.username} created "
                f"subtask '{subtask.title}'."
            ),
            metadata={"parent_task_id": parent.id},
            notifications=get_task_assignment_notifications(
                subtask,
                actor,
            ),
        )

        subtask_data = TaskSerializer(
            subtask,
            context={"project": parent.project},
        ).data

        schedule_project_event(
            parent.project_id,
            {
                "type": "task.created",
                "project_id": parent.project_id,
                "task_id": subtask.id,
                "parent_task_id": parent.id,
                "task": subtask_data,
            },
        )

        return Response(
            subtask_data,
            status=status.HTTP_201_CREATED,
        )


# ============================================================
# TASK COMMENTS AND @MENTIONS
# ============================================================

class TaskCommentListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, task_id):
        task = get_task_for_user(request.user, task_id)

        if task is None:
            return task_access_denied()

        comments = task.comments.select_related(
            "author__user",
            "author__organization",
        ).prefetch_related(
            "mentions__membership__user",
        )

        serializer = TaskCommentSerializer(
            comments,
            many=True,
            context={"task": task, "request": request},
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request, task_id):
        task = get_task_for_user(request.user, task_id)

        if task is None:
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

        actor = comment.author

        mentioned_memberships = list(
            comment.mentions.select_related(
                "membership__user",
            ).values_list(
                "membership_id",
                flat=True,
            )
        )

        notifications = []

        for mention in comment.mentions.select_related(
            "membership__user",
        ):
            notifications.append({
                "recipient": mention.membership,
                "notification_type": Notification.Type.TASK_MENTION,
                "message": (
                    f"{request.user.username} mentioned you "
                    f"on task '{task.title}'."
                ),
            })

        # Preserve the existing behavior: notify other project
        # members about the comment, excluding mentioned members.
        other_members = task.project.members.exclude(
            pk=actor.pk,
        ).exclude(
            pk__in=mentioned_memberships,
        )

        for recipient in other_members:
            notifications.append({
                "recipient": recipient,
                "notification_type": Notification.Type.TASK_COMMENT,
                "message": (
                    f"{request.user.username} commented "
                    f"on task '{task.title}'."
                ),
            })

        record_project_event(
            project=task.project,
            task=task,
            actor=actor,
            action=ProjectActivity.Action.COMMENT_ADDED,
            description=(
                f"{request.user.username} commented on "
                f"'{task.title}'."
            ),
            metadata={"comment_id": comment.id},
            notifications=notifications,
        )

        comment_data = TaskCommentSerializer(
            comment,
            context={"task": task, "request": request},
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


# ============================================================
# TASK FILE ATTACHMENTS
# ============================================================

class TaskAttachmentListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, task_id):
        task = get_task_for_user(request.user, task_id)

        if task is None:
            return task_access_denied()

        attachments = task.attachments.select_related(
            "uploaded_by__user",
            "uploaded_by__organization",
        )

        serializer = TaskAttachmentSerializer(
            attachments,
            many=True,
            context={"task": task, "request": request},
        )

        return Response(serializer.data)

    @transaction.atomic
    def post(self, request, task_id):
        task = get_task_for_user(request.user, task_id)

        if task is None:
            return task_access_denied()

        serializer = TaskAttachmentSerializer(
            data=request.data,
            context={
                "task": task,
                "request": request,
            },
        )

        serializer.is_valid(raise_exception=True)
        attachment = serializer.save()

        actor = attachment.uploaded_by

        record_project_event(
            project=task.project,
            task=task,
            actor=actor,
            action=ProjectActivity.Action.ATTACHMENT_ADDED,
            description=(
                f"{request.user.username} attached "
                f"'{attachment.original_name}' to '{task.title}'."
            ),
            metadata={"attachment_id": attachment.id},
        )

        attachment_data = TaskAttachmentSerializer(
            attachment,
            context={"task": task, "request": request},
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

        task = attachment.task
        project = task.project

        if not can_view_project(request.user, project):
            return task_access_denied()

        membership = get_user_membership(
            request.user,
            project.organization,
        )

        is_uploader = (
            attachment.uploaded_by.user_id == request.user.id
        )

        if not is_uploader and not is_owner_or_admin(membership):
            return Response(
                {"detail": "You cannot delete this attachment."},
                status=status.HTTP_403_FORBIDDEN,
            )

        attachment_name = attachment.original_name
        deleted_attachment_id = attachment.id
        project_id = project.id
        task_id = task.id

        attachment.file.delete(save=False)
        attachment.delete()

        schedule_project_event(
            project_id,
            {
                "type": "task.attachment_deleted",
                "project_id": project_id,
                "task_id": task_id,
                "attachment_id": deleted_attachment_id,
            },
        )

        return Response(
            {
                "detail": (
                    f"Attachment '{attachment_name}' "
                    "deleted successfully."
                )
            },
            status=status.HTTP_200_OK,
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
            return project_access_denied()

        activities = project.activities.select_related(
            "actor__user",
            "actor__organization",
            "task",
        ).all()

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
        notifications = Notification.objects.filter(
            recipient__user=request.user,
        ).select_related(
            "recipient",
            "actor__user",
            "project",
            "task",
        )

        unread_count = notifications.filter(
            is_read=False,
        ).count()

        serializer = NotificationSerializer(
            notifications,
            many=True,
        )

        return Response({
            "unread_count": unread_count,
            "notifications": serializer.data,
        })


class NotificationMarkReadView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def patch(self, request, notification_id):
        notification = get_object_or_404(
            Notification.objects.select_for_update(),
            pk=notification_id,
            recipient__user=request.user,
        )

        notification.is_read = True
        notification.save(update_fields=["is_read"])

        return Response(
            NotificationSerializer(notification).data,
            status=status.HTTP_200_OK,
        )


class NotificationMarkAllReadView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def patch(self, request):
        updated_count = Notification.objects.filter(
            recipient__user=request.user,
            is_read=False,
        ).update(is_read=True)

        return Response({
            "detail": "All notifications marked as read.",
            "updated_count": updated_count,
        })
