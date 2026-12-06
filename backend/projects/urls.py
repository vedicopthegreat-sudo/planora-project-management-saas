
from django.urls import path

from .views import (
    OrganizationProjectListCreateView,
    ProjectDetailView,
    ProjectMemberListView,
    ProjectTaskListCreateView,
    TaskDetailView,
    ProjectDashboardView,
    ProjectSubtaskListCreateView,
)

from .collaboration_views import (
    TaskCommentListCreateView,
    TaskCommentDetailView,
    TaskAttachmentListCreateView,
    TaskAttachmentDetailView,
    TaskAttachmentDownloadView,
    ProjectActivityListView,
    NotificationListView,
    NotificationDetailView,
    NotificationMarkAllReadView,
    ProjectWebSocketTicketView,
)


urlpatterns = [
    # ========================================================
    # ORGANIZATION PROJECTS
    # ========================================================

    path(
        "organizations/<int:organization_id>/dashboard/",
        ProjectDashboardView.as_view(),
        name="project-dashboard",
    ),

    path(
        "organizations/<int:organization_id>/",
        OrganizationProjectListCreateView.as_view(),
        name="organization-projects",
    ),

    # ========================================================
    # PROJECT DETAILS AND MEMBERS
    # ========================================================

    path(
        "<int:project_id>/",
        ProjectDetailView.as_view(),
        name="project-detail",
    ),

    path(
        "<int:project_id>/members/",
        ProjectMemberListView.as_view(),
        name="project-members",
    ),

    # Short-lived authentication ticket for project WebSockets.
    path(
        "<int:project_id>/websocket-ticket/",
        ProjectWebSocketTicketView.as_view(),
        name="project-websocket-ticket",
    ),

    path(
        "<int:project_id>/activity/",
        ProjectActivityListView.as_view(),
        name="project-activity",
    ),

    # ========================================================
    # PROJECT TASKS
    # ========================================================

    path(
        "<int:project_id>/tasks/",
        ProjectTaskListCreateView.as_view(),
        name="project-tasks",
    ),

    path(
        "tasks/<int:task_id>/",
        TaskDetailView.as_view(),
        name="task-detail",
    ),

    path(
        "tasks/<int:task_id>/subtasks/",
        ProjectSubtaskListCreateView.as_view(),
        name="task-subtasks",
    ),

    # ========================================================
    # TASK COMMENTS AND MENTIONS
    # ========================================================

    path(
        "tasks/<int:task_id>/comments/",
        TaskCommentListCreateView.as_view(),
        name="task-comments",
    ),

    path(
        "comments/<int:comment_id>/",
        TaskCommentDetailView.as_view(),
        name="task-comment-detail",
    ),

    # ========================================================
    # TASK ATTACHMENTS
    # ========================================================

    path(
        "tasks/<int:task_id>/attachments/",
        TaskAttachmentListCreateView.as_view(),
        name="task-attachments",
    ),

    path(
        "attachments/<int:attachment_id>/",
        TaskAttachmentDetailView.as_view(),
        name="task-attachment-detail",
    ),

    path(
        "attachments/<int:attachment_id>/download/",
        TaskAttachmentDownloadView.as_view(),
        name="task-attachment-download",
    ),

    # ========================================================
    # NOTIFICATIONS
    # ========================================================

    path(
        "notifications/",
        NotificationListView.as_view(),
        name="notification-list",
    ),

    path(
        "notifications/mark-all-read/",
        NotificationMarkAllReadView.as_view(),
        name="notification-mark-all-read",
    ),

    path(
        "notifications/<int:notification_id>/",
        NotificationDetailView.as_view(),
        name="notification-detail",
    ),
]
