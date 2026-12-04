
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from accounts.models import Membership, Organization, User


class Project(models.Model):

    class Status(models.TextChoices):
        PLANNING = "PLANNING", "Planning"
        ACTIVE = "ACTIVE", "Active"
        ON_HOLD = "ON_HOLD", "On Hold"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    class Priority(models.TextChoices):
        LOW = "LOW", "Low"
        MEDIUM = "MEDIUM", "Medium"
        HIGH = "HIGH", "High"
        URGENT = "URGENT", "Urgent"

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="projects",
    )

    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.PLANNING,
    )

    priority = models.CharField(
        max_length=10,
        choices=Priority.choices,
        default=Priority.MEDIUM,
    )

    start_date = models.DateField(null=True, blank=True)
    deadline = models.DateField(null=True, blank=True)

    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_projects",
    )

    members = models.ManyToManyField(
        Membership,
        blank=True,
        related_name="projects",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["organization", "deadline"]),
        ]

    def clean(self):
        super().clean()

        if self.start_date and self.deadline:
            if self.deadline < self.start_date:
                raise ValidationError({
                    "deadline": "The deadline cannot be before the start date."
                })

    def __str__(self):
        return self.name


class Task(models.Model):

    class Status(models.TextChoices):
        TODO = "TODO", "To Do"
        IN_PROGRESS = "IN_PROGRESS", "In Progress"
        IN_REVIEW = "IN_REVIEW", "In Review"
        DONE = "DONE", "Done"
        BLOCKED = "BLOCKED", "Blocked"

    class Priority(models.TextChoices):
        LOW = "LOW", "Low"
        MEDIUM = "MEDIUM", "Medium"
        HIGH = "HIGH", "High"
        URGENT = "URGENT", "Urgent"

    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="tasks",
    )

    parent = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="subtasks",
    )

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.TODO,
    )

    priority = models.CharField(
        max_length=10,
        choices=Priority.choices,
        default=Priority.MEDIUM,
    )

    deadline = models.DateField(null=True, blank=True)

    assignee = models.ForeignKey(
        Membership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_tasks",
    )

    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_tasks",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["project", "status"]),
            models.Index(fields=["project", "deadline"]),
            models.Index(fields=["assignee", "status"]),
        ]
        constraints = [
            models.CheckConstraint(
                condition=~Q(id=models.F("parent_id")),
                name="task_cannot_be_its_own_parent",
            ),
        ]

    def clean(self):
        super().clean()

        if self.parent_id:
            if self.parent.project_id != self.project_id:
                raise ValidationError({
                    "parent": "A parent task must belong to the same project."
                })

            if self.parent_id == self.pk:
                raise ValidationError({
                    "parent": "A task cannot be its own parent."
                })

        if self.assignee_id:
            if self.assignee.organization_id != self.project.organization_id:
                raise ValidationError({
                    "assignee": "The assignee must belong to the project's organization."
                })

            if not self.project.members.filter(
                pk=self.assignee_id
            ).exists():
                raise ValidationError({
                    "assignee": "The assignee must be a member of this project."
                })

    def __str__(self):
        return self.title


class TaskComment(models.Model):
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="comments",
    )

    author = models.ForeignKey(
        Membership,
        on_delete=models.CASCADE,
        related_name="task_comments",
    )

    content = models.TextField(max_length=10000)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["task", "created_at"]),
        ]

    def clean(self):
        super().clean()

        if self.author_id and self.task_id:
            if self.author.organization_id != self.task.project.organization_id:
                raise ValidationError({
                    "author": "The comment author must belong to the task's organization."
                })

            if not self.task.project.members.filter(
                pk=self.author_id
            ).exists():
                raise ValidationError({
                    "author": "The comment author must be a project member."
                })

    def __str__(self):
        return f"Comment on {self.task.title}"


class TaskMention(models.Model):
    comment = models.ForeignKey(
        TaskComment,
        on_delete=models.CASCADE,
        related_name="mentions",
    )

    membership = models.ForeignKey(
        Membership,
        on_delete=models.CASCADE,
        related_name="task_mentions",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["comment", "membership"],
                name="unique_task_comment_mention",
            ),
        ]
        indexes = [
            models.Index(fields=["membership", "created_at"]),
        ]

    def clean(self):
        super().clean()

        if self.comment_id and self.membership_id:
            project = self.comment.task.project

            if self.membership.organization_id != project.organization_id:
                raise ValidationError({
                    "membership": "The mentioned member must belong to the task's organization."
                })

            if not project.members.filter(pk=self.membership_id).exists():
                raise ValidationError({
                    "membership": "The mentioned member must be a project member."
                })

    def __str__(self):
        return f"Mention: {self.membership_id}"


class TaskAttachment(models.Model):
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="attachments",
    )

    uploaded_by = models.ForeignKey(
        Membership,
        on_delete=models.CASCADE,
        related_name="task_attachments",
    )

    file = models.FileField(
        upload_to="task_attachments/%Y/%m/",
    )

    original_name = models.CharField(max_length=255)

    file_size = models.PositiveBigIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["task", "created_at"]),
        ]

    def clean(self):
        super().clean()

        if self.uploaded_by_id and self.task_id:
            if self.uploaded_by.organization_id != self.task.project.organization_id:
                raise ValidationError({
                    "uploaded_by": "The uploader must belong to the task's organization."
                })

            if not self.task.project.members.filter(
                pk=self.uploaded_by_id
            ).exists():
                raise ValidationError({
                    "uploaded_by": "The uploader must be a project member."
                })

    def __str__(self):
        return self.original_name


class ProjectActivity(models.Model):

    class Action(models.TextChoices):
        PROJECT_CREATED = "PROJECT_CREATED", "Project created"
        PROJECT_UPDATED = "PROJECT_UPDATED", "Project updated"
        PROJECT_MEMBER_ADDED = "PROJECT_MEMBER_ADDED", "Project member added"
        PROJECT_MEMBER_REMOVED = "PROJECT_MEMBER_REMOVED", "Project member removed"
        TASK_CREATED = "TASK_CREATED", "Task created"
        TASK_UPDATED = "TASK_UPDATED", "Task updated"
        TASK_DELETED = "TASK_DELETED", "Task deleted"
        TASK_STATUS_CHANGED = "TASK_STATUS_CHANGED", "Task status changed"
        TASK_ASSIGNED = "TASK_ASSIGNED", "Task assigned"
        COMMENT_ADDED = "COMMENT_ADDED", "Comment added"
        ATTACHMENT_ADDED = "ATTACHMENT_ADDED", "Attachment added"

    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="activities",
    )

    task = models.ForeignKey(
        Task,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="activities",
    )

    actor = models.ForeignKey(
        Membership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="project_activities",
    )

    action = models.CharField(
        max_length=40,
        choices=Action.choices,
    )

    description = models.CharField(max_length=500)

    metadata = models.JSONField(default=dict, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["project", "-created_at"]),
            models.Index(fields=["task", "-created_at"]),
        ]

    def clean(self):
        super().clean()

        if self.task_id and self.task.project_id != self.project_id:
            raise ValidationError({
                "task": "The activity task must belong to this project."
            })

        if self.actor_id:
            if self.actor.organization_id != self.project.organization_id:
                raise ValidationError({
                    "actor": "The activity actor must belong to the project's organization."
                })

    def __str__(self):
        return self.description


class Notification(models.Model):

    class Type(models.TextChoices):
        TASK_ASSIGNED = "TASK_ASSIGNED", "Task assigned"
        TASK_UPDATED = "TASK_UPDATED", "Task updated"
        TASK_COMMENT = "TASK_COMMENT", "New task comment"
        TASK_MENTION = "TASK_MENTION", "You were mentioned"
        TASK_DEADLINE = "TASK_DEADLINE", "Task deadline reminder"
        PROJECT_UPDATE = "PROJECT_UPDATE", "Project update"
        PROJECT_MEMBER_ADDED = "PROJECT_MEMBER_ADDED", "Added to project"

    recipient = models.ForeignKey(
        Membership,
        on_delete=models.CASCADE,
        related_name="notifications",
    )

    actor = models.ForeignKey(
        Membership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sent_notifications",
    )

    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="notifications",
    )

    task = models.ForeignKey(
        Task,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notifications",
    )

    notification_type = models.CharField(
        max_length=30,
        choices=Type.choices,
    )

    message = models.CharField(max_length=500)

    is_read = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["recipient", "is_read", "-created_at"]),
        ]

    def clean(self):
        super().clean()

        if self.recipient_id:
            if self.recipient.organization_id != self.project.organization_id:
                raise ValidationError({
                    "recipient": "The recipient must belong to the project's organization."
                })

            if not self.project.members.filter(
                pk=self.recipient_id
            ).exists():
                raise ValidationError({
                    "recipient": "The recipient must be a project member."
                })

        if self.actor_id:
            if self.actor.organization_id != self.project.organization_id:
                raise ValidationError({
                    "actor": "The actor must belong to the project's organization."
                })

        if self.task_id and self.task.project_id != self.project_id:
            raise ValidationError({
                "task": "The notification task must belong to this project."
            })

    def __str__(self):
        return self.message
