
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  apiJson,
  buttonClass,
  formatDate,
  inputClass,
  jsonOptions,
  PRIORITIES,
  Project,
  secondaryButtonClass,
  statusLabel,
  Task,
  TASK_STATUSES,
  TaskComment,
  TaskAttachment,
  getTaskComments,
  createTaskComment,
  deleteTaskComment,
  getTaskAttachments,
  uploadTaskAttachment,
  deleteTaskAttachment,
  downloadTaskAttachment,
} from "@/lib/projects";

interface TaskForm {
  title: string;
  description: string;
  status: Task["status"];
  priority: Task["priority"];
  deadline: string;
  assignee: string;
}

const emptyForm: TaskForm = {
  title: "",
  description: "",
  status: "TODO",
  priority: "MEDIUM",
  deadline: "",
  assignee: "",
};

function TaskDetailContent() {
  const params = useParams<{
    id: string;
    projectId: string;
    taskId: string;
  }>();

  const router = useRouter();

  const organizationId = params.id;
  const projectId = params.projectId;
  const taskId = params.taskId;

  const [task, setTask] = useState<Task | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [subtasks, setSubtasks] = useState<Task[]>([]);

  const [comments, setComments] = useState<TaskComment[]>([]);
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);

  const [form, setForm] = useState<TaskForm>(emptyForm);
  const [subtaskTitle, setSubtaskTitle] = useState("");

  const [commentText, setCommentText] = useState("");
  const [mentionedMembers, setMentionedMembers] = useState<number[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingCollaboration, setLoadingCollaboration] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creatingSubtask, setCreatingSubtask] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadTask = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [taskData, projectData, subtaskData] = await Promise.all([
        apiJson<Task>(`/api/projects/tasks/${taskId}/`),
        apiJson<Project>(`/api/projects/${projectId}/`),
        apiJson<Task[]>(`/api/projects/tasks/${taskId}/subtasks/`),
      ]);

      if (taskData.project !== Number(projectId)) {
        throw new Error("This task does not belong to the selected project.");
      }

      setTask(taskData);
      setProject(projectData);
      setSubtasks(subtaskData);

      setForm({
        title: taskData.title,
        description: taskData.description || "",
        status: taskData.status,
        priority: taskData.priority,
        deadline: taskData.deadline || "",
        assignee: taskData.assignee
          ? String(taskData.assignee)
          : "",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load task.");
    } finally {
      setLoading(false);
    }
  }, [projectId, taskId]);

  const loadCollaboration = useCallback(async () => {
    setLoadingCollaboration(true);

    try {
      const [commentData, attachmentData] = await Promise.all([
        getTaskComments(Number(taskId)),
        getTaskAttachments(Number(taskId)),
      ]);

      setComments(commentData);
      setAttachments(attachmentData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load comments and attachments."
      );
    } finally {
      setLoadingCollaboration(false);
    }
  }, [taskId]);

  useEffect(() => {
    loadTask();
  }, [loadTask]);

  useEffect(() => {
    loadCollaboration();
  }, [loadCollaboration]);

  async function handleSaveTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.title.trim()) {
      setError("Task title is required.");
      return;
    }

    setError("");
    setSuccess("");
    setSaving(true);

    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        status: form.status,
        priority: form.priority,
        deadline: form.deadline || null,
        assignee: form.assignee ? Number(form.assignee) : null,
      };

      const updatedTask = await apiJson<Task>(
        `/api/projects/tasks/${taskId}/`,
        jsonOptions("PATCH", payload)
      );

      setTask(updatedTask);
      setSuccess("Task updated successfully.");
      await loadTask();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update task.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateSubtask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!subtaskTitle.trim()) {
      setError("Subtask title is required.");
      return;
    }

    setError("");
    setSuccess("");
    setCreatingSubtask(true);

    try {
      await apiJson<Task>(
        `/api/projects/tasks/${taskId}/subtasks/`,
        jsonOptions("POST", {
          title: subtaskTitle.trim(),
          description: "",
          status: "TODO",
          priority: "MEDIUM",
          deadline: null,
          assignee: null,
        })
      );

      setSubtaskTitle("");
      setSuccess("Subtask created successfully.");
      await loadTask();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create subtask.");
    } finally {
      setCreatingSubtask(false);
    }
  }

  async function handleSubtaskStatusChange(
    subtask: Task,
    newStatus: Task["status"]
  ) {
    setError("");
    setSuccess("");

    try {
      await apiJson<Task>(
        `/api/projects/tasks/${subtask.id}/`,
        jsonOptions("PATCH", { status: newStatus })
      );

      setSuccess("Subtask status updated.");
      await loadTask();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update subtask.");
    }
  }

  async function handleDeleteSubtask(subtask: Task) {
    const confirmed = window.confirm(`Delete subtask "${subtask.title}"?`);

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await apiJson(`/api/projects/tasks/${subtask.id}/`, {
        method: "DELETE",
      });

      setSuccess("Subtask deleted successfully.");
      await loadTask();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete subtask.");
    }
  }

  async function handleDeleteTask() {
    if (!task) return;

    const confirmed = window.confirm(
      `Delete "${task.title}" and all its subtasks?`
    );

    if (!confirmed) return;

    setError("");

    try {
      await apiJson(`/api/projects/tasks/${taskId}/`, {
        method: "DELETE",
      });

      router.push(`/organizations/${organizationId}/projects/${projectId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete task.");
    }
  }

  async function handlePostComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!commentText.trim()) {
      setError("Write a comment before posting.");
      return;
    }

    setError("");
    setSuccess("");
    setPostingComment(true);

    try {
      await createTaskComment(
        Number(taskId),
        commentText.trim(),
        mentionedMembers
      );

      setCommentText("");
      setMentionedMembers([]);
      setSuccess("Comment posted successfully.");

      await loadCollaboration();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to post comment.");
    } finally {
      setPostingComment(false);
    }
  }

  async function handleDeleteComment(comment: TaskComment) {
    const confirmed = window.confirm("Delete this comment?");

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await deleteTaskComment(comment.id);
      setSuccess("Comment deleted successfully.");
      await loadCollaboration();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete comment.");
    }
  }

  async function handleUploadAttachment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedFile) {
      setError("Please select a file first.");
      return;
    }

    setError("");
    setSuccess("");
    setUploadingFile(true);

    try {
      await uploadTaskAttachment(Number(taskId), selectedFile);

      setSelectedFile(null);

      const fileInput = document.getElementById(
        "task-attachment"
      ) as HTMLInputElement | null;

      if (fileInput) fileInput.value = "";

      setSuccess("File uploaded successfully.");
      await loadCollaboration();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to upload file.");
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleDownloadAttachment(attachment: TaskAttachment) {
    setError("");

    try {
      const blob = await downloadTaskAttachment(attachment.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = attachment.original_name;
      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to download file.");
    }
  }

  async function handleDeleteAttachment(attachment: TaskAttachment) {
    const confirmed = window.confirm(
      `Delete "${attachment.original_name}"?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      await deleteTaskAttachment(attachment.id);
      setSuccess("Attachment deleted successfully.");
      await loadCollaboration();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete attachment.");
    }
  }

  function toggleMention(memberId: number) {
    setMentionedMembers((current) =>
      current.includes(memberId)
        ? current.filter((id) => id !== memberId)
        : [...current, memberId]
    );
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-600">Loading task details...</p>
      </main>
    );
  }

  if (!task || !project) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        <div className="mx-auto max-w-3xl rounded-2xl bg-white p-8">
          <h1 className="text-xl font-bold text-slate-900">
            Task unavailable
          </h1>
          <p className="mt-3 text-sm text-red-600">
            {error || "This task could not be found."}
          </p>
          <button
            onClick={() =>
              router.push(`/organizations/${organizationId}/projects/${projectId}`)
            }
            className={`${buttonClass} mt-5`}
          >
            Back to project
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <button
            onClick={() => router.push("/dashboard")}
            className="text-2xl font-extrabold text-indigo-600"
          >
            Planora
          </button>

          <button
            onClick={() =>
              router.push(`/organizations/${organizationId}/projects/${projectId}`)
            }
            className={secondaryButtonClass}
          >
            ← Back to project
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-9">
        <div className="mb-6">
          <button
            onClick={() =>
              router.push(`/organizations/${organizationId}/projects/${projectId}`)
            }
            className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
          >
            {project.name}
          </button>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Task details
          </h1>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700"
          >
            {success}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <section className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-slate-900">Edit task</h2>

              <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                {statusLabel(task.status)}
              </span>
            </div>

            <form onSubmit={handleSaveTask} className="mt-6 space-y-5">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Task title
                </label>
                <input
                  className={inputClass}
                  value={form.title}
                  onChange={(event) =>
                    setForm({ ...form, title: event.target.value })
                  }
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  rows={5}
                  className={inputClass}
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  placeholder="Describe this task..."
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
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
                        status: event.target.value as Task["status"],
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
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Priority
                  </label>
                  <select
                    className={inputClass}
                    value={form.priority}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        priority: event.target.value as Task["priority"],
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

                <div>
                  <label className="mb-2 block text-sm font-semibold text-slate-700">
                    Assigned member
                  </label>
                  <select
                    className={inputClass}
                    value={form.assignee}
                    onChange={(event) =>
                      setForm({ ...form, assignee: event.target.value })
                    }
                  >
                    <option value="">Unassigned</option>
                    {project.member_details.map((member) => (
                      <option key={member.id} value={member.id}>
                        {member.username}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button type="submit" disabled={saving} className={buttonClass}>
                {saving ? "Saving..." : "Save task changes"}
              </button>
            </form>

            <div className="mt-8 border-t border-slate-100 pt-5">
              <h3 className="font-semibold text-slate-800">Task information</h3>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-slate-400">Created by</p>
                  <p className="mt-1 text-sm font-medium text-slate-700">
                    User #{task.created_by ?? "Unknown"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Assignee</p>
                  <p className="mt-1 text-sm font-medium text-slate-700">
                    {task.assignee_name || "Unassigned"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Created</p>
                  <p className="mt-1 text-sm font-medium text-slate-700">
                    {new Date(task.created_at).toLocaleDateString()}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Deadline</p>
                  <p className="mt-1 text-sm font-medium text-slate-700">
                    {formatDate(task.deadline)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-7 border-t border-red-100 pt-5">
              <button
                onClick={handleDeleteTask}
                className="rounded-lg border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                Delete task
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h2 className="text-xl font-bold text-slate-900">Subtasks</h2>

            <p className="mt-2 text-sm text-slate-500">
              Break this task into smaller pieces of work.
            </p>

            <form
              onSubmit={handleCreateSubtask}
              className="mt-5 flex flex-col gap-3 sm:flex-row"
            >
              <input
                className={inputClass}
                value={subtaskTitle}
                onChange={(event) => setSubtaskTitle(event.target.value)}
                placeholder="New subtask title"
                required
              />

              <button type="submit" disabled={creatingSubtask} className={buttonClass}>
                {creatingSubtask ? "Adding..." : "Add"}
              </button>
            </form>

            <div className="mt-6 space-y-4">
              {subtasks.map((subtask) => (
                <article
                  key={subtask.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <button
                    onClick={() =>
                      router.push(
                        `/organizations/${organizationId}/projects/${projectId}/tasks/${subtask.id}`
                      )
                    }
                    className="text-left font-semibold text-slate-900 hover:text-indigo-600"
                  >
                    {subtask.title}
                  </button>

                  <div className="mt-3">
                    <label className="mb-1 block text-xs font-semibold text-slate-500">
                      Status
                    </label>
                    <select
                      className={inputClass}
                      value={subtask.status}
                      onChange={(event) =>
                        handleSubtaskStatusChange(
                          subtask,
                          event.target.value as Task["status"]
                        )
                      }
                    >
                      {TASK_STATUSES.map((status) => (
                        <option key={status.value} value={status.value}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">
                      {subtask.priority} priority · {subtask.assignee_name || "Unassigned"}
                    </span>

                    <button
                      onClick={() => handleDeleteSubtask(subtask)}
                      className="text-xs font-semibold text-red-600 hover:text-red-800"
                    >
                      Delete subtask
                    </button>
                  </div>
                </article>
              ))}

              {subtasks.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center">
                  <p className="font-semibold text-slate-800">No subtasks yet</p>
                  <p className="mt-2 text-sm text-slate-500">
                    Add a subtask to break down this work.
                  </p>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* COMMENTS AND MENTIONS */}
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Comments and mentions
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Discuss this task with your project members and mention teammates.
          </p>

          <form onSubmit={handlePostComment} className="mt-6 space-y-4">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Write a comment
              </label>
              <textarea
                rows={4}
                className={inputClass}
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                placeholder="Share an update or ask a question..."
              />
            </div>

            <div>
              <p className="mb-3 text-sm font-semibold text-slate-700">
                @Mention project members
              </p>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {project.member_details.map((member) => (
                  <label
                    key={member.id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={mentionedMembers.includes(member.id)}
                      onChange={() => toggleMention(member.id)}
                    />
                    @{member.username}
                  </label>
                ))}
              </div>
            </div>

            <button type="submit" disabled={postingComment} className={buttonClass}>
              {postingComment ? "Posting..." : "Post comment"}
            </button>
          </form>

          <div className="mt-8 border-t border-slate-100 pt-6">
            <h3 className="font-semibold text-slate-800">Discussion</h3>

            {loadingCollaboration ? (
              <p className="mt-4 text-sm text-slate-500">Loading comments...</p>
            ) : comments.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No comments yet. Start the discussion.
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {comments.map((comment) => (
                  <article
                    key={comment.id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-800">
                        {comment.author_details?.username || "Project member"}
                      </p>
                      <p className="text-xs text-slate-400">
                        {new Date(comment.created_at).toLocaleString()}
                      </p>
                    </div>

                    <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">
                      {comment.content}
                    </p>

                    {comment.mentions?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {comment.mentions.map((mention) => (
                          <span
                            key={mention.id}
                            className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700"
                          >
                            @{mention.username || `Member #${mention.membership}`}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 flex justify-end">
                      <button
                        onClick={() => handleDeleteComment(comment)}
                        className="text-xs font-semibold text-red-600 hover:text-red-800"
                      >
                        Delete comment
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* FILE ATTACHMENTS */}
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">File attachments</h2>

          <p className="mt-2 text-sm text-slate-500">
            Upload and share documents or other files related to this task.
          </p>

          <form
            onSubmit={handleUploadAttachment}
            className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label
                htmlFor="task-attachment"
                className="mb-2 block text-sm font-semibold text-slate-700"
              >
                Choose a file (maximum 10 MB)
              </label>
              <input
                id="task-attachment"
                type="file"
                className={inputClass}
                onChange={(event) =>
                  setSelectedFile(event.target.files?.[0] || null)
                }
              />
            </div>

            <button
              type="submit"
              disabled={!selectedFile || uploadingFile}
              className={buttonClass}
            >
              {uploadingFile ? "Uploading..." : "Upload file"}
            </button>
          </form>

          <div className="mt-8 border-t border-slate-100 pt-6">
            <h3 className="font-semibold text-slate-800">Uploaded files</h3>

            {loadingCollaboration ? (
              <p className="mt-4 text-sm text-slate-500">Loading attachments...</p>
            ) : attachments.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                No files attached to this task yet.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {attachments.map((attachment) => (
                  <article
                    key={attachment.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4"
                  >
                    <div className="min-w-0">
                      <p className="break-all text-sm font-semibold text-slate-800">
                        {attachment.original_name}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {(attachment.file_size / 1024).toFixed(1)} KB
                        {" · "}
                        {attachment.uploader_details?.username || "Project member"}
                      </p>
                    </div>

                    <div className="flex gap-3">
                      <button
                        onClick={() => handleDownloadAttachment(attachment)}
                        className="text-sm font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        Download
                      </button>

                      <button
                        onClick={() => handleDeleteAttachment(attachment)}
                        className="text-sm font-semibold text-red-600 hover:text-red-800"
                      >
                        Delete
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      </section>
    </main>
  );
}

export default function TaskDetailPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm text-slate-600">Loading task details...</p>
        </main>
      }
    >
      <TaskDetailContent />
    </Suspense>
  );
}
