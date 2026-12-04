
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";

interface NotificationPreferences {
  email_notifications_enabled: boolean;
  email_task_assigned: boolean;
  email_task_comments: boolean;
  email_mentions: boolean;
}

interface ProfileResponse extends NotificationPreferences {
  id: number;
  username: string;
  email: string;
}

const initialPreferences: NotificationPreferences = {
  email_notifications_enabled: true,
  email_task_assigned: true,
  email_task_comments: true,
  email_mentions: true,
};

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-950 placeholder:text-slate-400 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100 disabled:text-slate-800";

async function readError(response: Response): Promise<string> {
  try {
    const data = await response.json();

    if (typeof data.detail === "string") return data.detail;
    if (typeof data.message === "string") return data.message;

    const messages = Object.values(data)
      .flatMap((value) =>
        Array.isArray(value) ? value : [value]
      )
      .filter((value): value is string => typeof value === "string");

    if (messages.length > 0) return messages.join(" ");
  } catch {
    // Use the default message below.
  }

  return `Request failed (${response.status}). Please try again.`;
}

export default function SettingsPage() {
  const [preferences, setPreferences] =
    useState<NotificationPreferences>(initialPreferences);

  const [loading, setLoading] = useState(true);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [pageError, setPageError] = useState("");
  const [preferenceMessage, setPreferenceMessage] = useState("");
  const [preferenceError, setPreferenceError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    async function loadSettings() {
      try {
        const response = await apiFetch("/api/auth/profile/details/");

        if (response.status === 401) {
          window.location.replace("/");
          return;
        }

        if (!response.ok) {
          throw new Error(await readError(response));
        }

        const result = await response.json();

        const profile: ProfileResponse = result.profile ?? result;

        setPreferences({
          email_notifications_enabled:
            profile.email_notifications_enabled ?? true,
          email_task_assigned: profile.email_task_assigned ?? true,
          email_task_comments: profile.email_task_comments ?? true,
          email_mentions: profile.email_mentions ?? true,
        });
      } catch (err) {
        setPageError(
          err instanceof Error
            ? err.message
            : "Unable to load account settings."
        );
      } finally {
        setLoading(false);
      }
    }

    loadSettings();
  }, []);

  function updatePreference(
    key: keyof NotificationPreferences,
    value: boolean
  ) {
    setPreferences((previous) => {
      const updated = {
        ...previous,
        [key]: value,
      };

      if (key === "email_notifications_enabled" && !value) {
        updated.email_task_assigned = false;
        updated.email_task_comments = false;
        updated.email_mentions = false;
      }

      if (
        key !== "email_notifications_enabled" &&
        value
      ) {
        updated.email_notifications_enabled = true;
      }

      return updated;
    });

    setPreferenceMessage("");
    setPreferenceError("");
  }

  async function handleSavePreferences(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSavingPreferences(true);
    setPreferenceMessage("");
    setPreferenceError("");

    try {
      const response = await apiFetch("/api/auth/profile/details/", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(preferences),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const result = await response.json();
      const profile = result.profile ?? result;

      setPreferences({
        email_notifications_enabled:
          profile.email_notifications_enabled ??
          preferences.email_notifications_enabled,
        email_task_assigned:
          profile.email_task_assigned ??
          preferences.email_task_assigned,
        email_task_comments:
          profile.email_task_comments ??
          preferences.email_task_comments,
        email_mentions:
          profile.email_mentions ??
          preferences.email_mentions,
      });

      setPreferenceMessage("Your notification preferences have been saved.");
    } catch (err) {
      setPreferenceError(
        err instanceof Error
          ? err.message
          : "Unable to save notification preferences."
      );
    } finally {
      setSavingPreferences(false);
    }
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setPasswordMessage("");
    setPasswordError("");

    if (newPassword !== confirmNewPassword) {
      setPasswordError("Your new passwords do not match.");
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError("Your new password must contain at least 8 characters.");
      return;
    }

    setChangingPassword(true);

    try {
      const response = await apiFetch("/api/auth/password/change/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
          confirm_new_password: confirmNewPassword,
        }),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const result = await response.json();

      setPasswordMessage(
        result.message || "Your password has been changed successfully."
      );

      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? err.message
          : "Unable to change your password."
      );
    } finally {
      setChangingPassword(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
          <p className="mt-4 text-sm font-medium text-slate-600">
            Loading account settings...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link
            href="/dashboard"
            className="text-2xl font-extrabold tracking-tight text-indigo-600"
          >
            Planora
          </Link>

          <nav className="flex flex-wrap items-center gap-2">
            <Link
              href="/dashboard"
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              Dashboard
            </Link>

            <Link
              href="/profile"
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              My Profile
            </Link>

            <span className="rounded-lg bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700">
              Settings
            </span>
          </nav>
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8">
          <p className="text-sm font-bold uppercase tracking-wider text-indigo-600">
            Account
          </p>

          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
            Account Settings
          </h1>

          <p className="mt-2 text-sm leading-6 text-slate-600">
            Manage your password and choose which email notifications you receive.
          </p>
        </div>

        {pageError && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {pageError}
          </div>
        )}

        <div className="space-y-7">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-xl">
                🔒
              </div>

              <h2 className="mt-4 text-xl font-bold text-slate-900">
                Change Password
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Choose a strong password to protect your account.
              </p>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-5">
              <div>
                <label
                  htmlFor="currentPassword"
                  className="mb-2 block text-sm font-semibold text-slate-800"
                >
                  Current password
                </label>

                <input
                  id="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  placeholder="Enter your current password"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="newPassword"
                  className="mb-2 block text-sm font-semibold text-slate-800"
                >
                  New password
                </label>

                <input
                  id="newPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  placeholder="Enter your new password"
                  className={inputClass}
                />

                <p className="mt-2 text-xs text-slate-500">
                  Use at least 8 characters. Your server may enforce additional password rules.
                </p>
              </div>

              <div>
                <label
                  htmlFor="confirmNewPassword"
                  className="mb-2 block text-sm font-semibold text-slate-800"
                >
                  Confirm new password
                </label>

                <input
                  id="confirmNewPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmNewPassword}
                  onChange={(event) => setConfirmNewPassword(event.target.value)}
                  placeholder="Enter your new password again"
                  className={inputClass}
                />
              </div>

              {passwordError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {passwordError}
                </div>
              )}

              {passwordMessage && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
                >
                  {passwordMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={
                  changingPassword ||
                  !currentPassword ||
                  !newPassword ||
                  !confirmNewPassword
                }
                className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {changingPassword ? "Updating password..." : "Update password"}
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-xl">
                ✉️
              </div>

              <h2 className="mt-4 text-xl font-bold text-slate-900">
                Email Notifications
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Choose which Planora activity you want to receive by email.
              </p>
            </div>

            <form onSubmit={handleSavePreferences} className="space-y-5">
              <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Enable email notifications
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    Turn all email notifications on or off.
                  </p>
                </div>

                <input
                  type="checkbox"
                  checked={preferences.email_notifications_enabled}
                  onChange={(event) =>
                    updatePreference(
                      "email_notifications_enabled",
                      event.target.checked
                    )
                  }
                  aria-label="Enable email notifications"
                  className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-indigo-600"
                />
              </div>

              <div className="space-y-4 pl-1">
                <label className="flex cursor-pointer items-start justify-between gap-4">
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      Task assignments
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      Receive an email when someone assigns a task to you.
                    </span>
                  </span>

                  <input
                    type="checkbox"
                    checked={preferences.email_task_assigned}
                    disabled={!preferences.email_notifications_enabled}
                    onChange={(event) =>
                      updatePreference("email_task_assigned", event.target.checked)
                    }
                    className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-indigo-600 disabled:cursor-not-allowed"
                  />
                </label>

                <div className="border-t border-slate-100" />

                <label className="flex cursor-pointer items-start justify-between gap-4">
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      Task comments
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      Receive an email when someone comments on a task.
                    </span>
                  </span>

                  <input
                    type="checkbox"
                    checked={preferences.email_task_comments}
                    disabled={!preferences.email_notifications_enabled}
                    onChange={(event) =>
                      updatePreference("email_task_comments", event.target.checked)
                    }
                    className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-indigo-600 disabled:cursor-not-allowed"
                  />
                </label>

                <div className="border-t border-slate-100" />

                <label className="flex cursor-pointer items-start justify-between gap-4">
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">
                      Mentions
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      Receive an email when a teammate mentions you.
                    </span>
                  </span>

                  <input
                    type="checkbox"
                    checked={preferences.email_mentions}
                    disabled={!preferences.email_notifications_enabled}
                    onChange={(event) =>
                      updatePreference("email_mentions", event.target.checked)
                    }
                    className="mt-1 h-5 w-5 shrink-0 cursor-pointer accent-indigo-600 disabled:cursor-not-allowed"
                  />
                </label>
              </div>

              {preferenceError && (
                <div
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >
                  {preferenceError}
                </div>
              )}

              {preferenceMessage && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
                >
                  {preferenceMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={savingPreferences}
                className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {savingPreferences ? "Saving preferences..." : "Save preferences"}
              </button>
            </form>
          </section>
        </div>
      </section>
    </main>
  );
}
