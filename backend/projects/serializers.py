
from django.db import transaction
from rest_framework import serializers

from accounts.models import Membership

from .models import (
    Notification,
    Project,
    ProjectActivity,
    Task,
    TaskAttachment,
    TaskComment,
    TaskMention,
)


# --------------------------------------------------
# SHARED HELPERS
# --------------------------------------------------

def get_project_membership(user, project):
    """
    Return the user's membership in the project's organization,
    provided they are also a member of the project.
    """

    if not user or not user.is_authenticated:
        return None

    membership = Membership.objects.filter(
        user=user,
        organization_id=project.organization_id,
    ).first()

    if membership is None:
        return None

    if not project.members.filter(pk=membership.pk).exists():
        return None

    return membership


# --------------------------------------------------
# PROJECT MEMBERS
# --------------------------------------------------

class ProjectMemberSerializer(serializers.ModelSerializer):
    username = serializers.CharField(
        source="user.username",
        read_only=True,
    )

    email = serializers.EmailField(
        source="user.email",
        read_only=True,
    )

    class Meta:
        model = Membership
        fields = [
            "id",
            "user",
            "username",
            "email",
            "role",
        ]
        read_only_fields = fields


# --------------------------------------------------
# TASK SUMMARY
# --------------------------------------------------

class TaskSummarySerializer(serializers.ModelSerializer):
    assignee_name = serializers.CharField(
        source="assignee.user.username",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Task
        fields = [
            "id",
            "title",
            "status",
            "priority",
            "deadline",
            "assignee",
            "assignee_name",
        ]


# --------------------------------------------------
# PROJECTS
# --------------------------------------------------

class ProjectSerializer(serializers.ModelSerializer):
    members = serializers.PrimaryKeyRelatedField(
        queryset=Membership.objects.all(),
        many=True,
        required=False,
    )

    member_details = ProjectMemberSerializer(
        source="members",
        many=True,
        read_only=True,
    )

    created_by_username = serializers.CharField(
        source="created_by.username",
        read_only=True,
        default=None,
    )

    task_count = serializers.SerializerMethodField()
    completed_task_count = serializers.SerializerMethodField()
    progress = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            "id",
            "organization",
            "name",
            "description",
            "status",
            "priority",
            "start_date",
            "deadline",
            "created_by",
            "created_by_username",
            "members",
            "member_details",
            "task_count",
            "completed_task_count",
            "progress",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "organization",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate_members(self, members):
        project = self.instance

        organization = (
            project.organization
            if project
            else self.context.get("organization")
        )

        if organization is None:
            raise serializers.ValidationError(
                "Organization context is required."
            )

        for member in members:
            if member.organization_id != organization.id:
                raise serializers.ValidationError(
                    "Every project member must belong to this organization."
                )

        return members

    def validate(self, attrs):
        start_date = attrs.get(
            "start_date",
            getattr(self.instance, "start_date", None),
        )

        deadline = attrs.get(
            "deadline",
            getattr(self.instance, "deadline", None),
        )

        if start_date and deadline and deadline < start_date:
            raise serializers.ValidationError({
                "deadline": "Deadline cannot be before the start date."
            })

        return attrs

    def get_task_count(self, obj):
        return obj.tasks.filter(parent__isnull=True).count()

    def get_completed_task_count(self, obj):
        return obj.tasks.filter(
            parent__isnull=True,
            status=Task.Status.DONE,
        ).count()

    def get_progress(self, obj):
        total = self.get_task_count(obj)

        if total == 0:
            return 0

        completed = self.get_completed_task_count(obj)

        return round((completed / total) * 100)


# --------------------------------------------------
# TASKS
# --------------------------------------------------

class TaskSerializer(serializers.ModelSerializer):
    assignee_name = serializers.CharField(
        source="assignee.user.username",
        read_only=True,
        default=None,
    )

    assignee_email = serializers.EmailField(
        source="assignee.user.email",
        read_only=True,
        default=None,
    )

    subtasks = TaskSummarySerializer(
        many=True,
        read_only=True,
    )

    subtask_count = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            "id",
            "project",
            "parent",
            "title",
            "description",
            "status",
            "priority",
            "deadline",
            "assignee",
            "assignee_name",
            "assignee_email",
            "created_by",
            "subtasks",
            "subtask_count",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "project",
            "created_by",
            "created_at",
            "updated_at",
        ]

    def validate_assignee(self, assignee):
        if assignee is None:
            return assignee

        project = self.context.get("project")

        if project is None and self.instance:
            project = self.instance.project

        if project is None:
            raise serializers.ValidationError(
                "Project context is required."
            )

        if assignee.organization_id != project.organization_id:
            raise serializers.ValidationError(
                "Assignee must belong to the project's organization."
            )

        if not project.members.filter(pk=assignee.pk).exists():
            raise serializers.ValidationError(
                "Assignee must be a member of this project."
            )

        return assignee

    def validate_parent(self, parent):
        if parent is None:
            return parent

        project = self.context.get("project")

        if project is None and self.instance:
            project = self.instance.project

        if project is None:
            raise serializers.ValidationError(
                "Project context is required."
            )

        if parent.project_id != project.id:
            raise serializers.ValidationError(
                "Parent task must belong to the same project."
            )

        if self.instance and parent.pk == self.instance.pk:
            raise serializers.ValidationError(
                "A task cannot be its own parent."
            )

        if self.instance and self.instance.pk:
            if parent.pk in self._get_descendant_ids(self.instance):
                raise serializers.ValidationError(
                    "A task cannot become a parent of its own descendant."
                )

        return parent

    def _get_descendant_ids(self, task):
        descendants = set()

        pending = list(
            task.subtasks.values_list("id", flat=True)
        )

        while pending:
            child_id = pending.pop()

            if child_id in descendants:
                continue

            descendants.add(child_id)

            pending.extend(
                Task.objects.filter(
                    parent_id=child_id
                ).values_list("id", flat=True)
            )

        return descendants

    def get_subtask_count(self, obj):
        return obj.subtasks.count()


# --------------------------------------------------
# TASK COMMENTS AND MENTIONS
# --------------------------------------------------

class TaskMentionSerializer(serializers.ModelSerializer):
    username = serializers.CharField(
        source="membership.user.username",
        read_only=True,
    )

    membership_details = ProjectMemberSerializer(
        source="membership",
        read_only=True,
    )

    class Meta:
        model = TaskMention
        fields = [
            "id",
            "membership",
            "username",
            "membership_details",
            "created_at",
        ]

        read_only_fields = fields


class TaskCommentSerializer(serializers.ModelSerializer):
    author_details = ProjectMemberSerializer(
        source="author",
        read_only=True,
    )

    mentions = TaskMentionSerializer(
        many=True,
        read_only=True,
    )

    mentioned_members = serializers.PrimaryKeyRelatedField(
        queryset=Membership.objects.all(),
        many=True,
        required=False,
        write_only=True,
    )

    class Meta:
        model = TaskComment
        fields = [
            "id",
            "task",
            "author",
            "author_details",
            "content",
            "mentions",
            "mentioned_members",
            "created_at",
            "updated_at",
        ]

        read_only_fields = [
            "id",
            "task",
            "author",
            "created_at",
            "updated_at",
        ]

    def validate_content(self, content):
        content = content.strip()

        if not content:
            raise serializers.ValidationError(
                "Comment cannot be empty."
            )

        return content

    def validate_mentioned_members(self, members):
        task = self.context.get("task")

        if task is None:
            raise serializers.ValidationError(
                "Task context is required."
            )

        member_ids = [member.pk for member in members]

        if len(member_ids) != len(set(member_ids)):
            raise serializers.ValidationError(
                "A member cannot be mentioned more than once."
            )

        for member in members:
            if member.organization_id != task.project.organization_id:
                raise serializers.ValidationError(
                    "Mentioned members must belong to the task's organization."
                )

            if not task.project.members.filter(pk=member.pk).exists():
                raise serializers.ValidationError(
                    "Mentioned members must belong to this project."
                )

        return members

    @transaction.atomic
    def create(self, validated_data):
        mentioned_members = validated_data.pop(
            "mentioned_members",
            [],
        )

        task = self.context.get("task")
        request = self.context.get("request")

        if task is None or request is None:
            raise serializers.ValidationError(
                "Task and request context are required."
            )

        author = get_project_membership(
            request.user,
            task.project,
        )

        if author is None:
            raise serializers.ValidationError(
                "You must be a project member to comment."
            )

        comment = TaskComment(
            task=task,
            author=author,
            **validated_data,
        )

        comment.full_clean()
        comment.save()

        for member in mentioned_members:
            mention = TaskMention(
                comment=comment,
                membership=member,
            )
            mention.full_clean()
            mention.save()

        return comment


# --------------------------------------------------
# TASK ATTACHMENTS
# --------------------------------------------------

class TaskAttachmentSerializer(serializers.ModelSerializer):
    uploader_details = ProjectMemberSerializer(
        source="uploaded_by",
        read_only=True,
    )

    class Meta:
        model = TaskAttachment
        fields = [
            "id",
            "task",
            "uploaded_by",
            "uploader_details",
            "file",
            "original_name",
            "file_size",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "task",
            "uploaded_by",
            "original_name",
            "file_size",
            "created_at",
        ]

    def validate_file(self, uploaded_file):
        if uploaded_file.size <= 0:
            raise serializers.ValidationError(
                "Empty files cannot be uploaded."
            )

        if uploaded_file.size > 10 * 1024 * 1024:
            raise serializers.ValidationError(
                "File size cannot exceed 10 MB."
            )

        return uploaded_file

    @transaction.atomic
    def create(self, validated_data):
        task = self.context.get("task")
        request = self.context.get("request")

        if task is None or request is None:
            raise serializers.ValidationError(
                "Task and request context are required."
            )

        uploader = get_project_membership(
            request.user,
            task.project,
        )

        if uploader is None:
            raise serializers.ValidationError(
                "You must be a project member to upload attachments."
            )

        uploaded_file = validated_data["file"]

        attachment = TaskAttachment(
            task=task,
            uploaded_by=uploader,
            original_name=uploaded_file.name[:255],
            file_size=uploaded_file.size,
            **validated_data,
        )

        attachment.full_clean()
        attachment.save()

        return attachment


# --------------------------------------------------
# PROJECT ACTIVITY FEED
# --------------------------------------------------

class ProjectActivitySerializer(serializers.ModelSerializer):
    actor_details = ProjectMemberSerializer(
        source="actor",
        read_only=True,
    )

    class Meta:
        model = ProjectActivity
        fields = [
            "id",
            "project",
            "task",
            "actor",
            "actor_details",
            "action",
            "description",
            "metadata",
            "created_at",
        ]

        read_only_fields = fields


# --------------------------------------------------
# IN-APP NOTIFICATIONS
# --------------------------------------------------

class NotificationSerializer(serializers.ModelSerializer):
    actor_details = ProjectMemberSerializer(
        source="actor",
        read_only=True,
    )

    project_name = serializers.CharField(
        source="project.name",
        read_only=True,
    )

    task_title = serializers.CharField(
        source="task.title",
        read_only=True,
        default=None,
    )

    class Meta:
        model = Notification
        fields = [
            "id",
            "recipient",
            "actor",
            "actor_details",
            "project",
            "project_name",
            "task",
            "task_title",
            "notification_type",
            "message",
            "is_read",
            "created_at",
        ]

        read_only_fields = [
            "id",
            "recipient",
            "actor",
            "actor_details",
            "project",
            "project_name",
            "task",
            "task_title",
            "notification_type",
            "message",
            "created_at",
        ]
