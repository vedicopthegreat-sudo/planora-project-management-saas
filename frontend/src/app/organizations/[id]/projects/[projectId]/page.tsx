
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";

import { apiFetch } from "@/lib/api";

import {
  apiJson,
  buttonClass,
  formatDate,
  inputClass,
  jsonOptions,
  type OrganizationMember,
  PRIORITIES,
  type Project,
  secondaryButtonClass,
  statusLabel,
  type Task,
  type TaskStatus,
  TASK_STATUSES,
} from "@/lib/projects";

import TaskViews from "./TaskViews";
import ProjectCollaborationPanel from "./ProjectCollaborationPanel";

interface UserProfile {
  id: number;
}

interface TaskForm {
  title: string;
  description: string;
  status: string;
  priority: string;
  deadline: string;
  assignee: string;
}

type RealtimeStatus = "connecting" | "connected" | "disconnected";

interface ProjectRealtimeEvent {
  type: string;
  project_id?: number;
  task_id?: number;
}

const emptyTaskForm: TaskForm = {
  title: "",
  description: "",
  status: "TODO",
  priority: "MEDIUM",
  deadline: "",
  assignee: "",
};

function ProjectWorkspacePageContent() {
  const params = useParams();
  const router = useRouter();

  const organizationId = String(params.id);
  const projectId = String(params.projectId);

  const [project, setProject] = useState<Project | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [organizationMembers, setOrganizationMembers] = useState<
    OrganizationMember[]
  >([]);
  const [user, setUser] = useState<UserProfile | null>(null);

  // Refresh the collaboration panel when a WebSocket event arrives.
  const [collaborationRefreshKey, setCollaborationRefreshKey] = useState(0);

  const [selectedMembers, setSelectedMembers] = useState<number[]>([]);
  const [taskForm, setTaskForm] = useState<TaskForm>(emptyTaskForm);

  const [loading, setLoading] = useState(true);
  const [savingProject, setSavingProject] = useState(false);
  const [savingMembers, setSavingMembers] = useState(false);
  const [creatingTask, setCreatingTask] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingProject, setEditingProject] = useState(false);

  const [realtimeStatus, setRealtimeStatus] =
    useState<RealtimeStatus>("connecting");

  const [projectForm, setProjectForm] = useState({
    name: "",
    description: "",
    status: "PLANNING",
    priority: "MEDIUM",
    start_date: "",
    deadline: "",
  });

  // ============================================================
  // LOAD PROJECT DATA
  // ============================================================

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        projectData,
        taskData,
        memberData,
        userData,
      ] = await Promise.all([
        apiJson<Project>(`/api/projects/${projectId}/`),
        apiJson<Task[]>(`/api/projects/${projectId}/tasks/`),
        apiJson<OrganizationMember[]>(
          `/api/organizations/${organizationId}/members/`
        ),
        apiJson<UserProfile>("/api/auth/profile/"),
      ]);

      setProject(projectData);
      setTasks(taskData);
      setOrganizationMembers(memberData);
      setUser(userData);

      setSelectedMembers(projectData.members || []);

      setProjectForm({
        name: projectData.name,
        description: projectData.description || "",
        status: projectData.status,
        priority: projectData.priority,
        start_date: projectData.start_date || "",
        deadline: projectData.deadline || "",
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load project."
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId, projectId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // ============================================================
  // REFRESH TASKS ONLY
  // Used by WebSocket events and task status changes.
  // ============================================================

  const refreshTasks = useCallback(async () => {
    try {
      const taskData = await apiJson<Task[]>(
        `/api/projects/${projectId}/tasks/`
      );

      setTasks(taskData);
    } catch (err) {
      console.error("Unable to refresh project tasks:", err);
    }
  }, [projectId]);

  // ============================================================
  // REAL-TIME PROJECT UPDATES
  // ============================================================

  useEffect(() => {
    if (!project) {
      return;
    }

    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let shouldReconnect = true;

    // In production, WebSocket connections go directly to Render.
    // In development, they connect to the local Django server.
    const apiUrl =
      process.env.NEXT_PUBLIC_API_URL ||
      (process.env.NODE_ENV === "development"
        ? "http://localhost:8000"
        : "https://planora-backend-ge00.onrender.com");

    const websocketUrl = apiUrl
      .replace(/^http/, "ws")
      .replace(/\/+$/, "");

    const scheduleReconnect = () => {
      if (!shouldReconnect || reconnectTimer) {
        return;
      }

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void connectWebSocket();
      }, 3000);
    };

    const connectWebSocket = async () => {
      if (!shouldReconnect) {
        return;
      }

      setRealtimeStatus("connecting");

      try {
        // Request the short-lived ticket through the authenticated API.
        const ticketResponse = await apiFetch(
          `/api/projects/${projectId}/websocket-ticket/`,
          {
            method: "POST",
            cache: "no-store",
          }
        );

        if (!ticketResponse.ok) {
          const responseText = await ticketResponse.text();

          throw new Error(
            `Unable to obtain WebSocket ticket (HTTP ${ticketResponse.status}). ${responseText}`
          );
        }

        const ticketData: {
          ticket?: string;
          expires_in?: number;
        } = await ticketResponse.json();

        if (!ticketData.ticket) {
          throw new Error(
            "The server did not return a WebSocket authentication ticket."
          );
        }

        // The component may have unmounted while the ticket was requested.
        if (!shouldReconnect) {
          return;
        }

        const ticketQuery = new URLSearchParams({
          ticket: ticketData.ticket,
        });

        socket = new WebSocket(
          `${websocketUrl}/ws/projects/${projectId}/?${ticketQuery.toString()}`
        );

        socket.onopen = () => {
          setRealtimeStatus("connected");
          console.info("Planora project WebSocket connected.");
        };

        socket.onmessage = (event) => {
          try {
            const data = JSON.parse(
              event.data
            ) as ProjectRealtimeEvent;

            if (data.type === "pong") {
              return;
            }

            if (
              data.project_id !== undefined &&
              String(data.project_id) !== projectId
            ) {
              return;
            }

            // Refresh the activity feed and in-app notifications.
            if (
              data.type === "activity.created" ||
              data.type === "notification.created"
            ) {
              setCollaborationRefreshKey((current) => current + 1);
            }

            // Refresh task data when a task changes.
            const taskEvents = [
              "task.created",
              "task.updated",
              "task.status_changed",
              "task.assigned",
              "task.deleted",
            ];

            if (taskEvents.includes(data.type)) {
              void refreshTasks();
            }
          } catch (err) {
            console.error(
              "Unable to process project WebSocket event:",
              err
            );
          }
        };

        socket.onerror = () => {
          setRealtimeStatus("disconnected");
        };

        socket.onclose = () => {
          setRealtimeStatus("disconnected");
          scheduleReconnect();
        };
      } catch (err) {
        if (!shouldReconnect) {
          return;
        }

        console.error(
          "Unable to establish Planora project WebSocket:",
          err
        );

        setRealtimeStatus("disconnected");
        scheduleReconnect();
      }
    };

    void connectWebSocket();

    return () => {
      shouldReconnect = false;

      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }

      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [projectId, project, refreshTasks]);

  // ============================================================
  // CURRENT USER PERMISSIONS
  // ============================================================

  const currentMembership = organizationMembers.find(
    (member) => member.user === user?.id
  );

  const isOwner = currentMembership?.role === "OWNER";

  const canManageProject =
    currentMembership?.role === "OWNER" ||
    currentMembership?.role === "ADMIN";

  const completedTasks = tasks.filter(
    (task) => task.status === "DONE"
  ).length;

  // ============================================================
  // MEMBER MANAGEMENT
  // ============================================================

  function toggleMember(memberId: number) {
    setSelectedMembers((current) =>
      current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId]
    );
  }

  async function handleSaveMembers() {
    setSavingMembers(true);
    setError("");
    setSuccess("");

    try {
      const updatedProject = await apiJson<Project>(
        `/api/projects/${projectId}/`,
        jsonOptions("PATCH", {
          members: selectedMembers,
        })
      );

      setProject(updatedProject);
      setSelectedMembers(updatedProject.members || []);
      setSuccess("Project members updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update project members."
      );
    } finally {
      setSavingMembers(false);
    }
  }

  // ============================================================
  // PROJECT EDITING
  // ============================================================

  async function handleSaveProject(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!project) return;

    setSavingProject(true);
    setError("");
    setSuccess("");

    try {
      const updatedProject = await apiJson<Project>(
        `/api/projects/${projectId}/`,
        jsonOptions("PATCH", projectForm)
      );

      setProject(updatedProject);

      setProjectForm({
        name: updatedProject.name,
        description: updatedProject.description || "",
        status: updatedProject.status,
        priority: updatedProject.priority,
        start_date: updatedProject.start_date || "",
        deadline: updatedProject.deadline || "",
      });

      setEditingProject(false);
      setSuccess("Project updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update project."
      );
    } finally {
      setSavingProject(false);
    }
  }

  // ============================================================
  // TASK CREATION
  // ============================================================

  async function handleCreateTask(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setCreatingTask(true);
    setError("");
    setSuccess("");

    try {
      const payload = {
        title: taskForm.title,
        description: taskForm.description,
        status: taskForm.status,
        priority: taskForm.priority,
        deadline: taskForm.deadline || null,
        assignee: taskForm.assignee
          ? Number(taskForm.assignee)
          : null,
      };

      await apiJson<Task>(
        `/api/projects/${projectId}/tasks/`,
        jsonOptions("POST", payload)
      );

      setTaskForm(emptyTaskForm);
      setSuccess("Task created successfully.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to create task."
      );
    } finally {
      setCreatingTask(false);
    }
  }

  // ============================================================
  // TASK STATUS UPDATE
  // Used by Kanban and List views.
  // ============================================================

 
async function handleTaskStatusChange(
  taskId: number,
  status: TaskStatus
) {
  setError("");
  setSuccess("");

  const previousTask = tasks.find(
    (task) => task.id === taskId
  );

  if (!previousTask || previousTask.status === status) {
    return;
  }

  // Immediately update the task on the frontend.
  setTasks((currentTasks) =>
    currentTasks.map((task) =>
      task.id === taskId
        ? { ...task, status }
        : task
    )
  );

  try {
    // Save the updated status on the backend.
    const updatedTask = await apiJson<Task>(
      `/api/projects/tasks/${taskId}/`,
      jsonOptions("PATCH", { status })
    );

    // Synchronize this task with the server response.
    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === taskId
          ? updatedTask
          : task
      )
    );

    setSuccess("Task status updated successfully.");
  } catch (err) {
    // Restore the previous status if saving fails.
    setTasks((currentTasks) =>
      currentTasks.map((task) =>
        task.id === taskId
          ? { ...task, status: previousTask.status }
          : task
      )
    );

    const message =
      err instanceof Error
        ? err.message
        : "Unable to update task status.";

    setError(message);

    throw err instanceof Error
      ? err
      : new Error(message);
  }
}

  // ============================================================
  // TASK DELETION
  // ============================================================

  async function handleDeleteTask(taskId: number) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this task? Its subtasks will also be affected."
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await apiJson(
        `/api/projects/tasks/${taskId}/`,
        { method: "DELETE" }
      );

      setSuccess("Task deleted successfully.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete task."
      );
    }
  }

  // ============================================================
  // PROJECT DELETION
  // ============================================================

  async function handleDeleteProject() {
    const confirmed = window.confirm(
      "Are you sure you want to delete this project? All its tasks and subtasks will also be deleted."
    );

    if (!confirmed) return;

    setDeletingProject(true);
    setError("");

    try {
      await apiJson(
        `/api/projects/${projectId}/`,
        { method: "DELETE" }
      );

      router.push(`/organizations/${organizationId}/projects`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete project."
      );

      setDeletingProject(false);
    }
  }

  // ============================================================
  // LOADING STATE
  // ============================================================

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm font-medium text-slate-600">
          Loading project...
        </p>
      </main>
    );
  }

  // ============================================================
  // PROJECT NOT FOUND
  // ============================================================

  if (!project) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-4xl rounded-xl border border-red-200 bg-white p-6">
          <h1 className="text-xl font-bold text-slate-900">
            Unable to open project
          </h1>

          <p className="mt-2 text-sm text-red-600">
            {error || "Project not found."}
          </p>

          <button
            type="button"
            onClick={() =>
              router.push(`/organizations/${organizationId}/projects`)
            }
            className={`${secondaryButtonClass} mt-5`}
          >
            Back to projects
          </button>
        </div>
      </main>
    );
  }

  // ============================================================
  // PROJECT WORKSPACE
  // ============================================================

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <button
              type="button"
              onClick={() =>
                router.push(`/organizations/${organizationId}/projects`)
              }
              className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
            >
              ← Back to Projects
            </button>

            <h1 className="mt-2 text-2xl font-bold text-slate-900">
              {project.name}
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Project workspace
            </p>

            <div className="mt-2 flex items-center gap-2">
              <span
                className={`h-2 w-2 rounded-full ${
                  realtimeStatus === "connected"
                    ? "bg-green-500"
                    : realtimeStatus === "connecting"
                      ? "bg-amber-500"
                      : "bg-red-500"
                }`}
              />

              <span className="text-xs font-medium text-slate-500">
                {realtimeStatus === "connected"
                  ? "Live updates connected"
                  : realtimeStatus === "connecting"
                    ? "Connecting to live updates..."
                    : "Live updates disconnected"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadData}
              className={secondaryButtonClass}
            >
              Refresh
            </button>

            {canManageProject && (
              <button
                type="button"
                onClick={() => setEditingProject((value) => !value)}
                className={buttonClass}
              >
                {editingProject ? "Cancel editing" : "Edit project"}
              </button>
            )}

            {isOwner && (
              <button
                type="button"
                onClick={handleDeleteProject}
                disabled={deletingProject}
                className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deletingProject ? "Deleting..." : "Delete project"}
              </button>
            )}
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700"
          >
            {success}
          </div>
        )}

        {/* PROJECT OVERVIEW */}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="inline-flex rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
                {statusLabel(project.status)}
              </span>

              <h2 className="mt-3 text-xl font-bold text-slate-900">
                {project.name}
              </h2>

              <p className="mt-2 max-w-3xl whitespace-pre-wrap text-sm leading-6 text-slate-600">
                {project.description || "No project description provided."}
              </p>
            </div>

            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
              {project.priority} priority
            </span>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">
                Total tasks
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {tasks.length}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">
                Completed tasks
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {completedTasks}/{tasks.length}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">
                Project members
              </p>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {project.member_details?.length || 0}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-slate-500">
                Deadline
              </p>
              <p className="mt-2 text-lg font-bold text-slate-900">
                {formatDate(project.deadline)}
              </p>
            </div>
          </div>

          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">
                Progress
              </span>

              <span className="text-sm font-bold text-indigo-600">
                {project.progress}%
              </span>
            </div>

            <div className="h-3 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{
                  width: `${Math.min(100, Math.max(0, project.progress))}%`,
                }}
              />
            </div>
          </div>
        </section>

        {/* EDIT PROJECT */}

        {editingProject && canManageProject && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">
              Edit project
            </h2>

            <form onSubmit={handleSaveProject} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Project name
                </label>

                <input
                  required
                  className={inputClass}
                  value={projectForm.name}
                  onChange={(event) =>
                    setProjectForm({
                      ...projectForm,
                      name: event.target.value,
                    })
                  }
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Description
                </label>

                <textarea
                  rows={4}
                  className={inputClass}
                  value={projectForm.description}
                  onChange={(event) =>
                    setProjectForm({
                      ...projectForm,
                      description: event.target.value,
                    })
                  }
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Status
                  </label>

                  <select
                    className={inputClass}
                    value={projectForm.status}
                    onChange={(event) =>
                      setProjectForm({
                        ...projectForm,
                        status: event.target.value,
                      })
                    }
                  >
                    {[
                      "PLANNING",
                      "ACTIVE",
                      "ON_HOLD",
                      "COMPLETED",
                      "CANCELLED",
                    ].map((status) => (
                      <option key={status} value={status}>
                        {statusLabel(status)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Priority
                  </label>

                  <select
                    className={inputClass}
                    value={projectForm.priority}
                    onChange={(event) =>
                      setProjectForm({
                        ...projectForm,
                        priority: event.target.value,
                      })
                    }
                  >
                    {PRIORITIES.map((priority) => (
                      <option
                        key={priority.value}
                        value={priority.value}
                      >
                        {priority.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Start date
                  </label>

                  <input
                    type="date"
                    className={inputClass}
                    value={projectForm.start_date}
                    onChange={(event) =>
                      setProjectForm({
                        ...projectForm,
                        start_date: event.target.value,
                      })
                    }
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Deadline
                  </label>

                  <input
                    type="date"
                    className={inputClass}
                    value={projectForm.deadline}
                    onChange={(event) =>
                      setProjectForm({
                        ...projectForm,
                        deadline: event.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingProject}
                className={buttonClass}
              >
                {savingProject ? "Saving..." : "Save project"}
              </button>
            </form>
          </section>
        )}

        {/* PROJECT MEMBERS */}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Project members
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Assign organization members to this project.
              </p>
            </div>

            <span className="text-sm font-medium text-slate-500">
              {project.member_details?.length || 0} members
            </span>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {organizationMembers.map((member) => {
              const checked = selectedMembers.includes(member.id);

              return (
                <label
                  key={member.id}
                  className={`flex items-center gap-3 rounded-xl border p-4 ${
                    checked
                      ? "border-indigo-300 bg-indigo-50"
                      : "border-slate-200"
                  } ${canManageProject ? "cursor-pointer" : ""}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!canManageProject}
                    onChange={() => toggleMember(member.id)}
                    className="h-4 w-4 accent-indigo-600"
                  />

                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-slate-900">
                      {member.username}
                    </span>

                    <span className="block truncate text-xs text-slate-500">
                      {member.email}
                    </span>

                    <span className="block text-xs text-slate-500">
                      {member.role}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>

          {organizationMembers.length === 0 && (
            <p className="mt-4 text-sm text-slate-500">
              No organization members found.
            </p>
          )}

          {canManageProject && (
            <button
              type="button"
              onClick={handleSaveMembers}
              disabled={savingMembers}
              className={`${buttonClass} mt-5`}
            >
              {savingMembers ? "Saving members..." : "Save project members"}
            </button>
          )}
        </section>

        {/* CREATE TASK */}

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">
            Create a task
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Add work items and assign them to project members.
          </p>

          <form onSubmit={handleCreateTask} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Task title
              </label>

              <input
                required
                className={inputClass}
                placeholder="Enter task title"
                value={taskForm.title}
                onChange={(event) =>
                  setTaskForm({
                    ...taskForm,
                    title: event.target.value,
                  })
                }
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Description
              </label>

              <textarea
                rows={3}
                className={inputClass}
                placeholder="Describe the task..."
                value={taskForm.description}
                onChange={(event) =>
                  setTaskForm({
                    ...taskForm,
                    description: event.target.value,
                  })
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Status
                </label>

                <select
                  className={inputClass}
                  value={taskForm.status}
                  onChange={(event) =>
                    setTaskForm({
                      ...taskForm,
                      status: event.target.value,
                    })
                  }
                >
                  {TASK_STATUSES.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Priority
                </label>

                <select
                  className={inputClass}
                  value={taskForm.priority}
                  onChange={(event) =>
                    setTaskForm({
                      ...taskForm,
                      priority: event.target.value,
                    })
                  }
                >
                  {PRIORITIES.map((priority) => (
                    <option
                      key={priority.value}
                      value={priority.value}
                    >
                      {priority.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Deadline
                </label>

                <input
                  type="date"
                  className={inputClass}
                  value={taskForm.deadline}
                  onChange={(event) =>
                    setTaskForm({
                      ...taskForm,
                      deadline: event.target.value,
                    })
                  }
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Assign to
                </label>

                <select
                  className={inputClass}
                  value={taskForm.assignee}
                  onChange={(event) =>
                    setTaskForm({
                      ...taskForm,
                      assignee: event.target.value,
                    })
                  }
                >
                  <option value="">Unassigned</option>

                  {project.member_details?.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.username}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingTask}
              className={buttonClass}
            >
              {creatingTask ? "Creating task..." : "+ Create task"}
            </button>
          </form>
        </section>

        {/* KANBAN, LIST AND CALENDAR VIEWS */}

        <TaskViews
          tasks={tasks}
          onOpenTask={(taskId) =>
            router.push(
              `/organizations/${organizationId}/projects/${projectId}/tasks/${taskId}`
            )
          }
          onStatusChange={handleTaskStatusChange}
          onDeleteTask={handleDeleteTask}
        />

        {/* PROJECT ACTIVITY FEED AND IN-APP NOTIFICATIONS */}

        <ProjectCollaborationPanel
          projectId={Number(projectId)}
          refreshKey={collaborationRefreshKey}
          onOpenTask={(taskId) =>
            router.push(
              `/organizations/${organizationId}/projects/${projectId}/tasks/${taskId}`
            )
          }
        />
      </section>
    </main>
  );
}

export default function ProjectWorkspacePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm font-medium text-slate-600">
            Loading project workspace...
          </p>
        </main>
      }
    >
      <ProjectWorkspacePageContent />
    </Suspense>
  );
}
