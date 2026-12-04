from django.contrib import admin

from .models import Project, Task


class TaskInline(admin.TabularInline):
    model = Task
    extra = 0
    fields = (
        "title",
        "status",
        "priority",
        "assignee",
        "deadline",
    )


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "organization",
        "status",
        "priority",
        "deadline",
        "created_by",
    )

    list_filter = (
        "status",
        "priority",
        "organization",
    )

    search_fields = (
        "name",
        "description",
        "organization__name",
    )

    filter_horizontal = ("members",)

    inlines = [TaskInline]


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "project",
        "status",
        "priority",
        "assignee",
        "deadline",
    )

    list_filter = (
        "status",
        "priority",
        "project",
    )

    search_fields = (
        "title",
        "description",
        "project__name",
    )

    autocomplete_fields = ()