
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  apiJson,
  buttonClass,
  formatDate,
  inputClass,
  jsonOptions,
  OrganizationMember,
  PRIORITIES,
  Project,
  ProjectDashboard,
  ProjectStatus,
  PROJECT_STATUSES,
  secondaryButtonClass,
  statusLabel,
} from "@/lib/projects";

interface Organization {
  id: number;
  name: string;
}

interface UserProfile {
  id: number;
}

interface ProjectForm {
  name: string;
  description: string;
  status: ProjectStatus;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  start_date: string;
  deadline: string;
  members: number[];
}

const emptyForm: ProjectForm = {
  name: "",
  description: "",
  status: "PLANNING",
  priority: "MEDIUM",
  start_date: "",
  deadline: "",
  members: [],
};

function StatCard({
  label,
  value,
  description,
}: {
  label: string;
  value: number;
  description: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{description}</p>
    </div>
  );
}

function ProjectCard({
  project,
  onOpen,
  onEdit,
  onDelete,
  canManage,
}: {
  project: Project;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  canManage: boolean;
}) {
  const priorityColor: Record<string, string> = {
    LOW: "bg-slate-100 text-slate-700",
    MEDIUM: "bg-blue-50 text-blue-700",
    HIGH: "bg-orange-50 text-orange-700",
    URGENT: "bg-red-50 text-red-700",
  };

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <button onClick={onOpen} className="text-left">
          <h3 className="text-lg font-bold text-slate-900 hover:text-indigo-600">
            {project.name}
          </h3>
        </button>

        <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          {statusLabel(project.status)}
        </span>
      </div>

      <p className="mt-3 min-h-10 text-sm leading-6 text-slate-500">
        {project.description || "No project description provided."}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            priorityColor[project.priority]
          }`}
        >
          {project.priority} priority
        </span>

        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
          {project.member_details?.length || 0} members
        </span>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex justify-between text-xs">
          <span className="font-medium text-slate-500">Progress</span>
          <span className="font-semibold text-slate-800">
            {project.progress}%
          </span>
        </div>

        <div className="h-2 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-indigo-600 transition-all"
            style={{
              width: `${Math.min(100, Math.max(0, project.progress))}%`,
            }}
          />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
        <div>
          <p className="text-xs text-slate-400">Deadline</p>
          <p className="mt-1 text-sm font-medium text-slate-700">
            {formatDate(project.deadline)}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-400">Tasks completed</p>
          <p className="mt-1 text-sm font-medium text-slate-700">
            {project.completed_task_count}/{project.task_count}
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <button onClick={onOpen} className={buttonClass}>
          Open project
        </button>

        {canManage && (
          <>
            <button onClick={onEdit} className={secondaryButtonClass}>
              Edit
            </button>

            <button
              onClick={onDelete}
              className="rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              Delete
            </button>
          </>
        )}
      </div>
    </article>
  );
}

function OrganizationProjectsContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const organizationId = params.id;

  const [organization, setOrganization] = useState<Organization | null>(null);
  const [dashboard, setDashboard] = useState<ProjectDashboard | null>(null);
  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [form, setForm] = useState<ProjectForm>(emptyForm);

  const currentMembership = members.find(
    (member) => member.user === user?.id
  );

  const canManage =
    currentMembership?.role === "OWNER" ||
    currentMembership?.role === "ADMIN";

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [
        profileData,
        organizationData,
        dashboardData,
        membersData,
      ] = await Promise.all([
        apiJson<UserProfile>("/api/auth/profile/"),
        apiJson<Organization>(
          `/api/organizations/${organizationId}/`
        ),
        apiJson<ProjectDashboard>(
          `/api/projects/organizations/${organizationId}/dashboard/`
        ),
        apiJson<OrganizationMember[]>(
          `/api/organizations/${organizationId}/members/`
        ),
      ]);

      setUser(profileData);
      setOrganization(organizationData);
      setDashboard(dashboardData);
      setMembers(membersData);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Unable to load projects.";

      setError(message);

      if (
        message.toLowerCase().includes("authentication") ||
        message.toLowerCase().includes("credentials")
      ) {
        router.replace("/");
      }
    } finally {
      setLoading(false);
    }
  }, [organizationId, router]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  function openCreateForm() {
    setEditingProject(null);
    setForm(emptyForm);
    setShowForm(true);
    setError("");
    setSuccess("");
  }

  function openEditForm(project: Project) {
    setEditingProject(project);

    setForm({
      name: project.name,
      description: project.description || "",
      status: project.status,
      priority: project.priority,
      start_date: project.start_date || "",
      deadline: project.deadline || "",
      members: project.members || [],
    });

    setShowForm(true);
    setError("");
    setSuccess("");
  }

  async function handleSaveProject(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!form.name.trim()) {
      setError("Project name is required.");
      return;
    }

    if (
      form.start_date &&
      form.deadline &&
      form.deadline < form.start_date
    ) {
      setError("Project deadline cannot be before its start date.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        start_date: form.start_date || null,
        deadline: form.deadline || null,
        members: form.members,
      };

      if (editingProject) {
        await apiJson<Project>(
          `/api/projects/${editingProject.id}/`,
          jsonOptions("PATCH", payload)
        );

        setSuccess("Project updated successfully.");
      } else {
        await apiJson<Project>(
          `/api/projects/organizations/${organizationId}/`,
          jsonOptions("POST", payload)
        );

        setSuccess("Project created successfully.");
      }

      setShowForm(false);
      setEditingProject(null);
      setForm(emptyForm);

      await loadPage();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to save project."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteProject(project: Project) {
    const confirmed = window.confirm(
      `Delete "${project.name}" and all its tasks? This cannot be undone.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await apiJson(
        `/api/projects/${project.id}/`,
        { method: "DELETE" }
      );

      setSuccess("Project deleted successfully.");
      await loadPage();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to delete project."
      );
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-600">Loading projects...</p>
      </main>
    );
  }

  if (!dashboard || !organization) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-4xl rounded-2xl bg-white p-8">
          <h1 className="text-xl font-bold text-slate-900">
            Unable to load projects
          </h1>
          <p className="mt-3 text-sm text-red-600">
            {error || "Please try again."}
          </p>
          <button
            onClick={() => router.push(`/organizations/${organizationId}`)}
            className={`${buttonClass} mt-5`}
          >
            Back to organization
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <button
              onClick={() => router.push("/dashboard")}
              className="text-2xl font-extrabold tracking-tight text-indigo-600"
            >
              Planora
            </button>
            <p className="mt-1 text-xs text-slate-500">
              Project management workspace
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => router.push("/dashboard")}
              className={secondaryButtonClass}
            >
              ←  Dashboard
            </button>

            <button
              onClick={() =>
                router.push(`/organizations/${organizationId}`)
              }
              className={secondaryButtonClass}
            >
              Organization
            </button>

            <button
              onClick={() => router.push("/organizations")}
              className={secondaryButtonClass}
            >
              All organizations
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-9">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wider text-indigo-600">
              {organization.name}
            </p>

            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Projects dashboard
            </h1>

            <p className="mt-2 text-sm text-slate-500">
              Organize projects, assign team members and track progress.
            </p>
          </div>

          {canManage && (
            <button onClick={openCreateForm} className={buttonClass}>
              + Create project
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700"
          >
            {success}
          </div>
        )}

        {showForm && canManage && (
          <section className="mt-8 rounded-2xl border border-indigo-100 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-slate-900">
                {editingProject ? "Edit project" : "Create project"}
              </h2>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-sm font-semibold text-slate-500 hover:text-slate-900"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSaveProject} className="mt-6 space-y-5">
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Project name
                  </label>
                  <input
                    className={inputClass}
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                    placeholder="Website redesign"
                    required
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Priority
                  </label>
                  <select
                    className={inputClass}
                    value={form.priority}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        priority: event.target.value as ProjectForm["priority"],
                      })
                    }
                  >
                    {PRIORITIES.map((priority) => (
                      <option key={priority.value} value={priority.value}>
                        {priority.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Status
                  </label>
                  <select
                    className={inputClass}
                    value={form.status}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        status: event.target.value as ProjectStatus,
                      })
                    }
                  >
                    {PROJECT_STATUSES.map((status) => (
                      <option key={status.value} value={status.value}>
                        {status.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Start date
                  </label>
                  <input
                    type="date"
                    className={inputClass}
                    value={form.start_date}
                    onChange={(event) =>
                      setForm({ ...form, start_date: event.target.value })
                    }
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Deadline
                  </label>
                  <input
                    type="date"
                    className={inputClass}
                    value={form.deadline}
                    onChange={(event) =>
                      setForm({ ...form, deadline: event.target.value })
                    }
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={4}
                  className={inputClass}
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  placeholder="Describe the project goals and scope..."
                />
              </div>

              <div>
                <p className="mb-3 text-sm font-semibold text-slate-700">
                  Assign project members
                </p>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {members.map((member) => (
                    <label
                      key={member.id}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={form.members.includes(member.id)}
                        onChange={(event) => {
                          setForm((previous) => ({
                            ...previous,
                            members: event.target.checked
                              ? [...previous.members, member.id]
                              : previous.members.filter(
                                  (id) => id !== member.id
                                ),
                          }));
                        }}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                      />

                      <span>
                        <span className="block font-semibold text-slate-800">
                          {member.username}
                        </span>
                        <span className="text-xs text-slate-500">
                          {member.role}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  The project creator is automatically assigned by the backend.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className={buttonClass}
                >
                  {saving
                    ? "Saving..."
                    : editingProject
                      ? "Save project changes"
                      : "Create project"}
                </button>

                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className={secondaryButtonClass}
                >
                  Cancel
                </button>
              </div>
            </form>
          </section>
        )}

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total projects"
            value={dashboard.total_projects}
            description="Projects available to you"
          />
          <StatCard
            label="Active projects"
            value={dashboard.active_projects}
            description="Currently in progress"
          />
          <StatCard
            label="Completed projects"
            value={dashboard.completed_projects}
            description="Successfully completed"
          />
          <StatCard
            label="Total tasks"
            value={dashboard.total_tasks}
            description="Top-level project tasks"
          />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Planning"
            value={dashboard.planning_projects}
            description="Not started yet"
          />
          <StatCard
            label="On hold"
            value={dashboard.on_hold_projects}
            description="Temporarily paused"
          />
          <StatCard
            label="To do"
            value={dashboard.todo_tasks}
            description="Tasks waiting"
          />
          <StatCard
            label="In progress"
            value={dashboard.in_progress_tasks}
            description="Tasks being worked on"
          />
          <StatCard
            label="Blocked"
            value={dashboard.blocked_tasks}
            description="Tasks needing attention"
          />
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              All projects
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {dashboard.projects.length} project
              {dashboard.projects.length === 1 ? "" : "s"}
            </p>
          </div>

          <button
            onClick={loadPage}
            className={secondaryButtonClass}
          >
            Refresh
          </button>
        </div>

        {dashboard.projects.length > 0 ? (
          <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {dashboard.projects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                canManage={Boolean(canManage)}
                onOpen={() =>
                  router.push(
                    `/organizations/${organizationId}/projects/${project.id}`
                  )
                }
                onEdit={() => openEditForm(project)}
                onDelete={() => handleDeleteProject(project)}
              />
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <h3 className="text-lg font-bold text-slate-900">
              No projects yet
            </h3>
            <p className="mt-2 text-sm text-slate-500">
              {canManage
                ? "Create your first project to start organizing team work."
                : "You haven't been assigned to any projects yet."}
            </p>

            {canManage && (
              <button
                onClick={openCreateForm}
                className={`${buttonClass} mt-5`}
              >
                Create your first project
              </button>
            )}
          </div>
        )}
      </section>
    </main>
  );
}

export default function OrganizationProjectsPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-600">
            Loading projects...
          </p>
        </main>
      }
    >
      <OrganizationProjectsContent />
    </Suspense>
  );
}
