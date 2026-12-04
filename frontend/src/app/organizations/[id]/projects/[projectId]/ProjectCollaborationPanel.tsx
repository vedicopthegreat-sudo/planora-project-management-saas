"use client";

import { useCallback, useEffect, useState } from "react";
import { apiJson } from "@/lib/projects";

// ============================================================
// TYPES
// ============================================================

type Activity = {
  id: number;
  project: number;
  task: number | null;
  actor: number | null;
  actor_details?: {
    username?: string;
    email?: string;
  } | null;
  action: string;
  description: string;
  metadata?: Record<string, unknown>;
  created_at: string;
};

type Notification = {
  id: number;
  recipient: number;
  actor: number | null;
  actor_details?: {
    username?: string;
    email?: string;
  } | null;
  project: number;
  project_name: string;
  task: number | null;
  task_title: string | null;
  notification_type: string;
  message: string;
  is_read: boolean;
  created_at: string;
};

type NotificationResponse = {
  unread_count: number;
  notifications: Notification[];
};

type Props = {
  projectId: number;
  refreshKey?: number;
  onOpenTask?: (taskId: number) => void;
};

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Unknown date";
  }

  return date.toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function displayAction(value: string) {
  return value
    .replaceAll(".", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

// ============================================================
// PROJECT COLLABORATION PANEL
// ============================================================

export default function ProjectCollaborationPanel({
  projectId,
  refreshKey = 0,
  onOpenTask,
}: Props) {
  const [activeTab, setActiveTab] = useState<
    "activity" | "notifications"
  >("activity");

  const [activities, setActivities] = useState<Activity[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ============================================================
  // LOAD PROJECT ACTIVITY
  // ============================================================

  const loadActivities = useCallback(async () => {
    const data = await apiJson<Activity[]>(
      `/api/projects/${projectId}/activity/`
    );

    setActivities(Array.isArray(data) ? data : []);
  }, [projectId]);

  // ============================================================
  // LOAD PROJECT NOTIFICATIONS
  // ============================================================

  const loadNotifications = useCallback(async () => {
    const data = await apiJson<NotificationResponse>(
      "/api/projects/notifications/"
    );

    const projectNotifications = (data.notifications || []).filter(
      (notification) => notification.project === projectId
    );

    setNotifications(projectNotifications);

    setUnreadCount(
      projectNotifications.filter(
        (notification) => !notification.is_read
      ).length
    );
  }, [projectId]);

  // ============================================================
  // REFRESH ACTIVITY AND NOTIFICATIONS
  // ============================================================

  const refreshAll = useCallback(async () => {
    setError("");

    const results = await Promise.allSettled([
      loadActivities(),
      loadNotifications(),
    ]);

    const failed = results.some(
      (result) => result.status === "rejected"
    );

    if (failed) {
      setError(
        "Some collaboration information could not be loaded."
      );
    }

    setLoading(false);
  }, [loadActivities, loadNotifications]);

  // ============================================================
  // AUTOMATIC REFRESH
  //
  // 1. Loads data when the component first opens.
  // 2. Reloads when refreshKey changes.
  // 3. Refreshes automatically every 15 seconds.
  // ============================================================

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (mounted) {
        await refreshAll();
      }
    };

    void load();

    const interval = window.setInterval(() => {
      if (mounted) {
        void refreshAll();
      }
    }, 15000);

    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, [refreshAll, refreshKey]);

  // ============================================================
  // MARK ONE NOTIFICATION AS READ
  // ============================================================

  const markAsRead = async (notificationId: number) => {
    try {
      await apiJson<Notification>(
        `/api/projects/notifications/${notificationId}/`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            is_read: true,
          }),
        }
      );

      setNotifications((previous) =>
        previous.map((notification) =>
          notification.id === notificationId
            ? {
                ...notification,
                is_read: true,
              }
            : notification
        )
      );

      setUnreadCount((previous) => Math.max(0, previous - 1));

      setError("");
    } catch (err) {
      console.error(
        "Could not mark notification as read:",
        err
      );

      setError("Could not mark the notification as read.");
    }
  };

  // ============================================================
  // MARK ALL PROJECT NOTIFICATIONS AS READ
  //
  // Updates only notifications belonging to this project.
  // ============================================================

  const markAllAsRead = async () => {
    const unread = notifications.filter(
      (notification) => !notification.is_read
    );

    if (unread.length === 0) {
      return;
    }

    try {
      await Promise.all(
        unread.map((notification) =>
          apiJson<Notification>(
            `/api/projects/notifications/${notification.id}/`,
            {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                is_read: true,
              }),
            }
          )
        )
      );

      setNotifications((previous) =>
        previous.map((notification) => ({
          ...notification,
          is_read: true,
        }))
      );

      setUnreadCount(0);
      setError("");
    } catch (err) {
      console.error(
        "Could not mark all notifications as read:",
        err
      );

      setError(
        "Some notifications could not be marked as read."
      );

      await refreshAll();
    }
  };

  // ============================================================
  // USER INTERFACE
  // ============================================================

  return (
    <section className="mt-8 rounded-xl border border-gray-200 bg-white p-5 shadow-sm dark:border-gray-700 dark:bg-gray-900">

      {/* HEADER */}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
            Project collaboration
          </h2>

          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            Follow project activity and notifications.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshAll()}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          Refresh
        </button>
      </div>

      {/* TABS */}

      <div className="mb-5 flex gap-2 border-b border-gray-200 dark:border-gray-700">
        <button
          type="button"
          onClick={() => setActiveTab("activity")}
          className={`border-b-2 px-4 py-3 text-sm font-medium ${
            activeTab === "activity"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
          }`}
        >
          Activity
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("notifications")}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium ${
            activeTab === "notifications"
              ? "border-blue-600 text-blue-600"
              : "border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
          }`}
        >
          Notifications

          {unreadCount > 0 && (
            <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs text-white">
              {unreadCount}
            </span>
          )}
        </button>
      </div>

      {/* ERROR MESSAGE */}

      {error && (
        <p
          role="alert"
          className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
        >
          {error}
        </p>
      )}

      {/* LOADING */}

      {loading ? (
        <p className="py-8 text-center text-sm text-gray-500">
          Loading collaboration information...
        </p>
      ) : activeTab === "activity" ? (

        // ======================================================
        // ACTIVITY FEED
        // ======================================================

        <div>
          {activities.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">
              No project activity yet.
            </p>
          ) : (
            <div className="space-y-4">
              {activities.map((activity) => (
                <div
                  key={activity.id}
                  className="flex gap-3 border-b border-gray-100 pb-4 last:border-0 dark:border-gray-800"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    {(activity.actor_details?.username || "U")
                      .charAt(0)
                      .toUpperCase()}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-gray-800 dark:text-gray-200">
                      <span className="font-semibold">
                        {activity.actor_details?.username ||
                          "A team member"}
                      </span>{" "}

                      {activity.description ||
                        displayAction(activity.action)}
                    </p>

                    <p className="mt-1 text-xs text-gray-500">
                      {formatDate(activity.created_at)}
                    </p>

                    {activity.task !== null &&
                      onOpenTask && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenTask(activity.task!)
                          }
                          className="mt-2 text-xs font-medium text-blue-600 hover:underline"
                        >
                          Open related task
                        </button>
                      )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (

        // ======================================================
        // NOTIFICATIONS
        // ======================================================

        <div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {unreadCount} unread notification
              {unreadCount === 1 ? "" : "s"}
            </p>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllAsRead()}
                className="text-sm font-medium text-blue-600 hover:underline"
              >
                Mark all as read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">
              No notifications for this project.
            </p>
          ) : (
            <div className="space-y-3">
              {notifications.map((notification) => (
                <div
                  key={notification.id}
                  className={`rounded-lg border p-4 ${
                    notification.is_read
                      ? "border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-900"
                      : "border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900 dark:text-white">
                        {notification.message}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {notification.actor_details?.username
                          ? `From ${notification.actor_details.username} · `
                          : ""}
                        {formatDate(notification.created_at)}
                      </p>

                      {notification.task !== null &&
                        onOpenTask && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTask(notification.task!)
                            }
                            className="mt-2 text-xs font-medium text-blue-600 hover:underline"
                          >
                            Open task
                          </button>
                        )}
                    </div>

                    {!notification.is_read && (
                      <button
                        type="button"
                        onClick={() =>
                          void markAsRead(notification.id)
                        }
                        className="shrink-0 text-xs font-medium text-blue-600 hover:underline"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}