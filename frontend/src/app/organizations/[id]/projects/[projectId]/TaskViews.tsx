
"use client";

import { useMemo, useState } from "react";
import type { DragEvent } from "react";

import type { Task, TaskStatus } from "@/lib/projects";

import {
  formatDate,
  statusLabel,
  TASK_STATUSES,
} from "@/lib/projects";

type ViewMode = "KANBAN" | "LIST" | "CALENDAR";

interface TaskViewsProps {
  tasks: Task[];
  onOpenTask: (taskId: number) => void;
  onStatusChange: (
    taskId: number,
    status: TaskStatus
  ) => Promise<void>;
  onDeleteTask: (taskId: number) => void;
}

const VIEW_OPTIONS: {
  value: ViewMode;
  label: string;
}[] = [
  { value: "KANBAN", label: "Kanban" },
  { value: "LIST", label: "List" },
  { value: "CALENDAR", label: "Calendar" },
];

const WEEK_DAYS = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
];

function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function TaskCard({
  task,
  onOpenTask,
}: {
  task: Task;
  onOpenTask: (taskId: number) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpenTask(task.id)}
      className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left text-slate-900 shadow-sm transition hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words font-semibold text-slate-900">
          {task.title}
        </h3>

        <span
          className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${
            task.priority === "URGENT"
              ? "bg-red-100 text-red-700"
              : task.priority === "HIGH"
                ? "bg-orange-100 text-orange-700"
                : task.priority === "MEDIUM"
                  ? "bg-amber-100 text-amber-700"
                  : "bg-slate-100 text-slate-600"
          }`}
        >
          {task.priority}
        </span>
      </div>

      <p className="mt-2 line-clamp-2 text-sm leading-5 text-slate-500">
        {task.description || "No description provided."}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
          {task.assignee_name || "Unassigned"}
        </span>

        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
          {statusLabel(task.status)}
        </span>
      </div>

      {task.deadline && (
        <p className="mt-3 text-xs text-slate-500">
          <span className="font-semibold">Deadline:</span>{" "}
          {formatDate(task.deadline)}
        </p>
      )}
    </button>
  );
}

export default function TaskViews({
  tasks,
  onOpenTask,
  onStatusChange,
  onDeleteTask,
}: TaskViewsProps) {
  const [view, setView] = useState<ViewMode>("KANBAN");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(
    null
  );

  const [changingTaskId, setChangingTaskId] = useState<number | null>(
    null
  );

  const [calendarDate, setCalendarDate] = useState(
    () => new Date()
  );

  const [viewError, setViewError] = useState("");

  // SEARCH AND FILTER

  const filteredTasks = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return tasks.filter((task) => {
      const matchesSearch =
        !normalizedSearch ||
        task.title.toLowerCase().includes(normalizedSearch) ||
        (task.description || "")
          .toLowerCase()
          .includes(normalizedSearch) ||
        (task.assignee_name || "")
          .toLowerCase()
          .includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "ALL" ||
        task.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [tasks, search, statusFilter]);

  // TASK STATUS UPDATE

  async function updateStatus(
    taskId: number,
    newStatus: TaskStatus
  ) {
    const task = tasks.find((item) => item.id === taskId);

    if (
      !task ||
      task.status === newStatus ||
      changingTaskId !== null
    ) {
      return;
    }

    setChangingTaskId(taskId);
    setViewError("");

    try {
      await onStatusChange(taskId, newStatus);
    } catch (error) {
      setViewError(
        error instanceof Error
          ? error.message
          : "Unable to update task status."
      );
    } finally {
      setChangingTaskId(null);
      setDraggedTaskId(null);
    }
  }

  // KANBAN DRAG AND DROP

  function handleDragStart(
    event: DragEvent<HTMLDivElement>,
    taskId: number
  ) {
    if (changingTaskId !== null) {
      event.preventDefault();
      return;
    }

    setDraggedTaskId(taskId);

    event.dataTransfer.setData(
      "text/plain",
      String(taskId)
    );

    event.dataTransfer.effectAllowed = "move";
  }

  function handleDragEnd() {
    setDraggedTaskId(null);
  }

  function handleDragOver(
    event: DragEvent<HTMLDivElement>
  ) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }

  function handleDrop(
    event: DragEvent<HTMLDivElement>,
    newStatus: TaskStatus
  ) {
    event.preventDefault();

    const taskId = Number(
      event.dataTransfer.getData("text/plain")
    );

    if (!Number.isInteger(taskId) || taskId <= 0) {
      setDraggedTaskId(null);
      return;
    }

    void updateStatus(taskId, newStatus);
  }

  // CALENDAR DATA

  const monthStart = new Date(
    calendarDate.getFullYear(),
    calendarDate.getMonth(),
    1
  );

  const calendarStart = new Date(
    calendarDate.getFullYear(),
    calendarDate.getMonth(),
    1 - ((monthStart.getDay() + 6) % 7)
  );

  const calendarDays = useMemo(() => {
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(calendarStart);
      date.setDate(calendarStart.getDate() + index);
      return date;
    });
  }, [
    calendarDate.getFullYear(),
    calendarDate.getMonth(),
  ]);

  const tasksByDate = useMemo(() => {
    const grouped: Record<string, Task[]> = {};

    for (const task of filteredTasks) {
      if (!task.deadline) {
        continue;
      }

      if (!grouped[task.deadline]) {
        grouped[task.deadline] = [];
      }

      grouped[task.deadline].push(task);
    }

    return grouped;
  }, [filteredTasks]);

  // CALENDAR NAVIGATION

  function changeMonth(amount: number) {
    setCalendarDate(
      (current) =>
        new Date(
          current.getFullYear(),
          current.getMonth() + amount,
          1
        )
    );
  }

  function goToToday() {
    setCalendarDate(new Date());
  }

  // FORM CONTROL STYLING
  // Explicit text colors prevent white text in dark browser themes.

  const formControlClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 caret-indigo-600 placeholder:text-slate-400 [color-scheme:light] outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

  const selectOptionClass =
    "bg-white text-slate-900";

  // RENDER

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Task views
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Organize and manage project tasks in different views.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {VIEW_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setView(option.value)}
              aria-pressed={view === option.value}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                view === option.value
                  ? "bg-indigo-600 text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {viewError && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          {viewError}
        </div>
      )}

      {/* SEARCH AND STATUS FILTER */}

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search tasks by title, description or assignee..."
          aria-label="Search tasks"
          className={formControlClass}
        />

        <select
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value)
          }
          aria-label="Filter tasks by status"
          className={formControlClass}
        >
          <option className={selectOptionClass} value="ALL">
            All statuses
          </option>

          {TASK_STATUSES.map((status) => (
            <option
              key={status.value}
              value={status.value}
              className={selectOptionClass}
            >
              {status.label}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-6">
        {/* KANBAN VIEW */}

        {view === "KANBAN" && (
          <div className="grid gap-4 xl:grid-cols-5">
            {TASK_STATUSES.map((status) => {
              const columnTasks = filteredTasks.filter(
                (task) => task.status === status.value
              );

              return (
                <div
                  key={status.value}
                  onDragOver={handleDragOver}
                  onDrop={(event) =>
                    handleDrop(event, status.value)
                  }
                  className={`min-h-72 rounded-xl bg-slate-50 p-3 transition ${
                    draggedTaskId !== null
                      ? "border border-dashed border-indigo-300"
                      : "border border-transparent"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-800">
                      {status.label}
                    </h3>

                    <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">
                      {columnTasks.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {columnTasks.map((task) => (
                      <div
                        key={task.id}
                        draggable={changingTaskId === null}
                        onDragStart={(event) =>
                          handleDragStart(event, task.id)
                        }
                        onDragEnd={handleDragEnd}
                        className={`cursor-grab active:cursor-grabbing ${
                          draggedTaskId === task.id
                            ? "opacity-40"
                            : ""
                        } ${
                          changingTaskId === task.id
                            ? "pointer-events-none opacity-60"
                            : ""
                        }`}
                      >
                        <TaskCard
                          task={task}
                          onOpenTask={onOpenTask}
                        />
                      </div>
                    ))}

                    {columnTasks.length === 0 && (
                      <div className="rounded-lg border border-dashed border-slate-300 p-5 text-center">
                        <p className="text-xs font-medium text-slate-400">
                          {draggedTaskId !== null
                            ? "Drop task here"
                            : "No tasks in this column"}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* LIST VIEW */}

        {view === "LIST" && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-3">Task</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Priority</th>
                  <th className="px-3 py-3">Assignee</th>
                  <th className="px-3 py-3">Deadline</th>
                  <th className="px-3 py-3">Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredTasks.map((task) => (
                  <tr
                    key={task.id}
                    className="border-b border-slate-100 transition hover:bg-slate-50"
                  >
                    <td className="max-w-xs px-3 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenTask(task.id)}
                        className="break-words text-left font-semibold text-slate-900 hover:text-indigo-600"
                      >
                        {task.title}
                      </button>

                      {task.description && (
                        <p className="mt-1 line-clamp-1 text-xs text-slate-500">
                          {task.description}
                        </p>
                      )}
                    </td>

                    <td className="px-3 py-3">
                      <select
                        value={task.status}
                        disabled={changingTaskId !== null}
                        onChange={(event) =>
                          void updateStatus(
                            task.id,
                            event.target.value as TaskStatus
                          )
                        }
                        aria-label={`Change status of ${task.title}`}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900 [color-scheme:light] outline-none focus:border-indigo-500 disabled:opacity-50"
                      >
                        {TASK_STATUSES.map((status) => (
                          <option
                            key={status.value}
                            value={status.value}
                            className={selectOptionClass}
                          >
                            {status.label}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-3 py-3">
                      <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700">
                        {task.priority}
                      </span>
                    </td>

                    <td className="px-3 py-3 text-slate-600">
                      {task.assignee_name || "Unassigned"}
                    </td>

                    <td className="px-3 py-3 text-slate-600">
                      {formatDate(task.deadline)}
                    </td>

                    <td className="space-x-3 px-3 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenTask(task.id)}
                        className="font-semibold text-indigo-600 hover:text-indigo-800"
                      >
                        Open
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        className="font-semibold text-red-600 hover:text-red-800"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredTasks.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-3 py-12 text-center"
                    >
                      <p className="font-semibold text-slate-700">
                        No matching tasks found
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        Try changing your search or filters.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* CALENDAR VIEW */}

        {view === "CALENDAR" && (
          <div>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-900">
                {calendarDate.toLocaleDateString(undefined, {
                  month: "long",
                  year: "numeric",
                })}
              </h3>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => changeMonth(-1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  ← Previous
                </button>

                <button
                  type="button"
                  onClick={goToToday}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Today
                </button>

                <button
                  type="button"
                  onClick={() => changeMonth(1)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Next →
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[700px]">
                <div className="grid grid-cols-7 border-l border-t border-slate-200">
                  {WEEK_DAYS.map((day) => (
                    <div
                      key={day}
                      className="border-b border-r border-slate-200 bg-slate-50 p-3 text-center text-xs font-bold text-slate-600"
                    >
                      {day}
                    </div>
                  ))}

                  {calendarDays.map((date) => {
                    const key = dateKey(date);
                    const dayTasks = tasksByDate[key] || [];

                    const currentMonth =
                      date.getMonth() === calendarDate.getMonth();

                    const today =
                      key === dateKey(new Date());

                    return (
                      <div
                        key={key}
                        className={`min-h-28 border-b border-r border-slate-200 p-1.5 sm:min-h-32 ${
                          currentMonth
                            ? "bg-white"
                            : "bg-slate-50"
                        }`}
                      >
                        <div
                          className={`mb-2 flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                            today
                              ? "bg-indigo-600 text-white"
                              : currentMonth
                                ? "text-slate-700"
                                : "text-slate-400"
                          }`}
                        >
                          {date.getDate()}
                        </div>

                        <div className="space-y-1">
                          {dayTasks.slice(0, 3).map((task) => (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => onOpenTask(task.id)}
                              title={task.title}
                              className="block w-full truncate rounded bg-indigo-50 px-1.5 py-1 text-left text-[10px] font-semibold text-indigo-700 transition hover:bg-indigo-100"
                            >
                              {task.title}
                            </button>
                          ))}

                          {dayTasks.length > 3 && (
                            <p className="px-1 text-[10px] font-medium text-slate-500">
                              +{dayTasks.length - 3} more
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-500">
              Tasks are displayed according to their deadlines.
              Tasks without a deadline are not shown in the calendar.
            </p>
          </div>
        )}
      </div>

      {/* FOOTER */}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
        <p className="text-xs text-slate-500">
          Showing{" "}
          <span className="font-semibold text-slate-700">
            {filteredTasks.length}
          </span>{" "}
          of{" "}
          <span className="font-semibold text-slate-700">
            {tasks.length}
          </span>{" "}
          tasks.
        </p>

        {changingTaskId !== null && (
          <p className="text-xs font-medium text-indigo-600">
            Updating task status...
          </p>
        )}
      </div>
    </section>
  );
}
