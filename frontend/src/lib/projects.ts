
import { apiFetch } from "@/lib/api";

// ============================================================
// PROJECT AND TASK TYPES
// ============================================================

export type ProjectStatus =
  | "PLANNING"
  | "ACTIVE"
  | "ON_HOLD"
  | "COMPLETED"
  | "CANCELLED";

export type Priority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type TaskStatus =
  | "TODO"
  | "IN_PROGRESS"
  | "IN_REVIEW"
  | "DONE"
  | "BLOCKED";

export interface ProjectMember {
  id: number;
  user: number;
  username: string;
  email: string;
  role: "OWNER" | "ADMIN" | "MEMBER";
}

export interface OrganizationMember extends ProjectMember {
  organization: number;
  joined_at: string;
}

export interface Project {
  id: number;
  organization: number;
  name: string;
  description: string;
  status: ProjectStatus;
  priority: Priority;
  start_date: string | null;
  deadline: string | null;
  created_by: number | null;
  created_by_username: string | null;
  members: number[];
  member_details: ProjectMember[];
  task_count: number;
  completed_task_count: number;
  progress: number;
  created_at: string;
  updated_at: string;
}

export interface TaskSummary {
  id: number;
  title: string;
  status: TaskStatus;
  priority: Priority;
  deadline: string | null;
  assignee: number | null;
  assignee_name: string | null;
}

export interface Task {
  id: number;
  project: number;
  parent: number | null;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  deadline: string | null;
  assignee: number | null;
  assignee_name: string | null;
  assignee_email: string | null;
  created_by: number | null;
  subtasks: TaskSummary[];
  subtask_count: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectDashboard {
  total_projects: number;
  planning_projects: number;
  active_projects: number;
  on_hold_projects: number;
  completed_projects: number;
  total_tasks: number;
  todo_tasks: number;
  in_progress_tasks: number;
  in_review_tasks: number;
  completed_tasks: number;
  blocked_tasks: number;
  projects: Project[];
}

// ============================================================
// COLLABORATION TYPES
// ============================================================

export interface TaskMention {
  id: number;
  membership: number;
  username?: string;
  email?: string;
}

export interface TaskComment {
  id: number;
  task: number;
  author: number;
  author_details?: ProjectMember;
  content: string;
  mentions: TaskMention[];
  created_at: string;
  updated_at: string;
}

export interface TaskAttachment {
  id: number;
  task: number;
  uploaded_by: number;
  uploader_details?: ProjectMember;
  file: string;
  original_name: string;
  file_size: number;
  created_at: string;
}

export interface ProjectActivity {
  id: number;
  project: number;
  task: number | null;
  actor: number | null;
  action: string;
  description: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Notification {
  id: number;
  recipient: number;
  actor: number | null;
  project: number;
  task: number | null;
  notification_type: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface NotificationResponse {
  unread_count: number;
  notifications: Notification[];
}

// ============================================================
// CONSTANTS
// ============================================================

export const PROJECT_STATUSES: {
  value: ProjectStatus;
  label: string;
}[] = [
  { value: "PLANNING", label: "Planning" },
  { value: "ACTIVE", label: "Active" },
  { value: "ON_HOLD", label: "On Hold" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const TASK_STATUSES: {
  value: TaskStatus;
  label: string;
}[] = [
  { value: "TODO", label: "To Do" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "IN_REVIEW", label: "In Review" },
  { value: "DONE", label: "Done" },
  { value: "BLOCKED", label: "Blocked" },
];

export const PRIORITIES: {
  value: Priority;
  label: string;
}[] = [
  { value: "LOW", label: "Low" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HIGH", label: "High" },
  { value: "URGENT", label: "Urgent" },
];

// ============================================================
// API UTILITIES
// ============================================================

export async function readApiError(
  response: Response
): Promise<string> {
  try {
    const data = await response.json();

    if (typeof data.detail === "string") {
      return data.detail;
    }

    if (typeof data === "string") {
      return data;
    }

    if (typeof data === "object" && data !== null) {
      const firstValue = Object.values(data)[0];

      if (typeof firstValue === "string") {
        return firstValue;
      }

      if (Array.isArray(firstValue) && firstValue.length > 0) {
        return String(firstValue[0]);
      }
    }

    return "Something went wrong. Please try again.";
  } catch {
    return "Something went wrong. Please try again.";
  }
}

export async function apiJson<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await apiFetch(path, options);

  if (!response.ok) {
    throw new Error(await readApiError(response));
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export function jsonOptions(
  method: string,
  data: unknown
): RequestInit {
  return {
    method,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  };
}

// ============================================================
// TASK COMMENTS AND @MENTIONS
// ============================================================

export function getTaskComments(
  taskId: number
): Promise<TaskComment[]> {
  return apiJson(`/api/projects/tasks/${taskId}/comments/`);
}

export function createTaskComment(
  taskId: number,
  content: string,
  mentionedMembers: number[] = []
): Promise<TaskComment> {
  return apiJson(
    `/api/projects/tasks/${taskId}/comments/`,
    jsonOptions("POST", {
      content,
      mentioned_members: mentionedMembers,
    })
  );
}

export function deleteTaskComment(
  commentId: number
): Promise<{ detail: string }> {
  return apiJson(
    `/api/projects/comments/${commentId}/`,
    { method: "DELETE" }
  );
}

// ============================================================
// TASK ATTACHMENTS
// ============================================================

export function getTaskAttachments(
  taskId: number
): Promise<TaskAttachment[]> {
  return apiJson(`/api/projects/tasks/${taskId}/attachments/`);
}

export async function uploadTaskAttachment(
  taskId: number,
  file: File
): Promise<TaskAttachment> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await apiFetch(
    `/api/projects/tasks/${taskId}/attachments/`,
    {
      method: "POST",
      body: formData,
    }
  );

  if (!response.ok) {
    throw new Error(await readApiError(response));
  }

  return response.json() as Promise<TaskAttachment>;
}

export function deleteTaskAttachment(
  attachmentId: number
): Promise<{ detail: string }> {
  return apiJson(
    `/api/projects/attachments/${attachmentId}/`,
    { method: "DELETE" }
  );
}

export async function downloadTaskAttachment(
  attachmentId: number
): Promise<Blob> {
  const response = await apiFetch(
    `/api/projects/attachments/${attachmentId}/download/`
  );

  if (!response.ok) {
    throw new Error(await readApiError(response));
  }

  return response.blob();
}

// ============================================================
// PROJECT ACTIVITY
// ============================================================

export function getProjectActivity(
  projectId: number
): Promise<ProjectActivity[]> {
  return apiJson(
    `/api/projects/${projectId}/activity/`
  );
}

// ============================================================
// IN-APP NOTIFICATIONS
// ============================================================

export function getNotifications(
  unreadOnly = false
): Promise<NotificationResponse> {
  const query = unreadOnly ? "?unread_only=true" : "";

  return apiJson(
    `/api/projects/notifications/${query}`
  );
}

export function markNotificationRead(
  notificationId: number,
  isRead = true
): Promise<Notification> {
  return apiJson(
    `/api/projects/notifications/${notificationId}/`,
    jsonOptions("PATCH", {
      is_read: isRead,
    })
  );
}

export function markAllNotificationsRead(): Promise<{
  detail: string;
  updated_count: number;
}> {
  return apiJson(
    "/api/projects/notifications/mark-all-read/",
    { method: "POST" }
  );
}

// ============================================================
// FORMATTING AND STYLING
// ============================================================

export function formatDate(value: string | null): string {
  if (!value) return "No deadline";

  return new Date(`${value}T00:00:00`).toLocaleDateString(
    undefined,
    {
      day: "numeric",
      month: "short",
      year: "numeric",
    }
  );
}

export function statusLabel(value: string): string {
  return value.replaceAll("_", " ");
}

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

export const buttonClass =
  "inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50";

export const secondaryButtonClass =
  "inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
