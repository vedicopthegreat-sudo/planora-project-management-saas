
"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiFetch } from "@/lib/api";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

interface UserProfile {
  id: number;
  username: string;
  email: string;
}

interface Organization {
  id: number;
  name: string;
  slug: string;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export default function Dashboard() {
  const router = useRouter();
  const menuRef = useRef<HTMLDivElement>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [organizationsLoading, setOrganizationsLoading] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [openingProjects, setOpeningProjects] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadProfile() {
      try {
        const response = await apiFetch("/api/auth/profile/");

        if (response.status === 401) {
          window.location.replace("/");
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to load your account.");
        }

        const data: UserProfile = await response.json();
        setUser(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to connect to Planora. Please try again."
        );
      } finally {
        setLoading(false);
      }
    }

    loadProfile();
  }, []);

  useEffect(() => {
    async function loadOrganizations() {
      try {
        const response = await apiFetch("/api/organizations/");

        if (response.status === 401) {
          router.replace("/");
          return;
        }

        if (!response.ok) {
          throw new Error("Unable to load your organizations.");
        }

        const data: Organization[] = await response.json();
        setOrganizations(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load your organizations."
        );
      } finally {
        setOrganizationsLoading(false);
      }
    }

    loadOrganizations();
  }, [router]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  function handleOpenProjects() {
    if (organizationsLoading || openingProjects) {
      return;
    }

    setError("");

    if (organizations.length === 0) {
      router.push("/organizations");
      return;
    }

    setOpeningProjects(true);

    const organization = organizations[0];

    router.push(`/organizations/${organization.id}/projects`);
  }

  async function handleLogout() {
    setLoggingOut(true);
    setError("");
    setProfileMenuOpen(false);

    try {
      const response = await apiFetch("/api/auth/logout/", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Logout failed. Please try again.");
      }

      window.location.replace("/");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to log out."
      );
      setLoggingOut(false);
    }
  }

  const initials = (user?.username || "U")
    .trim()
    .slice(0, 2)
    .toUpperCase();

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
          <p className="mt-4 text-sm font-medium text-slate-600">
            Loading Planora...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link
            href="/dashboard"
            className="shrink-0 text-2xl font-extrabold tracking-tight text-indigo-600"
          >
            Planora
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => router.push("/organizations")}
              className="hidden rounded-lg bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-100 sm:inline-flex"
            >
              Organizations
            </button>

            <Link
              href="/invitations"
              className="hidden rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:inline-flex"
            >
              My Invitations
            </Link>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setProfileMenuOpen((open) => !open)}
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                aria-label="Open account menu"
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white py-1.5 pl-1.5 pr-3 transition hover:border-indigo-300 hover:bg-slate-50"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                  {initials}
                </span>

                <span className="hidden max-w-32 text-left sm:block">
                  <span className="block truncate text-sm font-semibold text-slate-900">
                    {user?.username || "My Account"}
                  </span>
                  <span className="block text-xs text-slate-500">
                    Account
                  </span>
                </span>

                <svg
                  className={`h-4 w-4 text-slate-500 transition ${
                    profileMenuOpen ? "rotate-180" : ""
                  }`}
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.09 1.032l-4.25 4.5a.75.75 0 01-1.09 0l-4.25-4.5a.75.75 0 01.02-1.052z"
                    clipRule="evenodd"
                  />
                </svg>
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-3 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
                >
                  <div className="border-b border-slate-100 px-4 py-4">
                    <p className="truncate text-sm font-bold text-slate-900">
                      {user?.username || "My Account"}
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {user?.email || ""}
                    </p>
                  </div>

                  <div className="p-2">
                    <Link
                      href="/profile"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <span className="text-lg">👤</span>
                      My Profile
                    </Link>

                    <Link
                      href="/settings"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <span className="text-lg">⚙️</span>
                      Account Settings
                    </Link>

                    <Link
                      href="/organizations"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <span className="text-lg">🏢</span>
                      Organizations
                    </Link>

                    <Link
                      href="/invitations"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-700 transition hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      <span className="text-lg">✉️</span>
                      My Invitations
                    </Link>
                  </div>

                  <div className="border-t border-slate-100 p-2">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      disabled={loggingOut}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-60"
                    >
                      <span className="text-lg">↪</span>
                      {loggingOut ? "Logging out..." : "Logout"}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="hidden rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-60 lg:inline-flex"
            >
              {loggingOut ? "Logging out..." : "Logout"}
            </button>
          </div>
        </div>

        <div className="flex gap-2 border-t border-slate-100 px-4 py-2 sm:hidden">
          <Link
            href="/organizations"
            className="flex-1 rounded-lg bg-indigo-50 px-3 py-2 text-center text-xs font-semibold text-indigo-700"
          >
            Organizations
          </Link>
          <Link
            href="/invitations"
            className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-semibold text-slate-700"
          >
            Invitations
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-8 sm:px-9 sm:py-10">
            <p className="text-sm font-semibold tracking-wider text-indigo-100">
              YOUR WORKSPACE
            </p>

            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
              Welcome, {user?.username || "there"}!
            </h2>

            <p className="mt-3 max-w-xl text-sm leading-6 text-indigo-100 sm:text-base">
              Manage your projects, organize your team, and keep your work moving forward.
            </p>
          </div>

          <div className="grid gap-6 px-6 py-7 sm:grid-cols-2 sm:px-9">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Account email
              </p>
              <p className="mt-2 break-all font-semibold text-slate-900">
                {user?.email || "Not available"}
              </p>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Username
              </p>
              <p className="mt-2 font-semibold text-slate-900">
                {user?.username || "Not available"}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-slate-900">
              Workspace
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Access your organizations and projects.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <button
              type="button"
              onClick={() => router.push("/organizations")}
              className="group rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-1 hover:border-indigo-300 hover:shadow-lg sm:p-7"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-2xl">
                🏢
              </div>

              <h3 className="mt-5 text-lg font-bold text-slate-900">
                Organizations
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                Create organizations, manage your workspaces, and manage your teams.
              </p>

              <span className="mt-5 inline-block text-sm font-bold text-indigo-600 group-hover:text-indigo-800">
                Manage organizations →
              </span>
            </button>

            <button
              type="button"
              onClick={handleOpenProjects}
              disabled={organizationsLoading || openingProjects}
              className="group rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-1 hover:border-indigo-300 hover:shadow-lg disabled:cursor-wait disabled:opacity-70 sm:p-7"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-2xl">
                📋
              </div>

              <h3 className="mt-5 text-lg font-bold text-slate-900">
                Projects
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                Create and manage projects, organize tasks, assign team members, and track progress.
              </p>

              <span className="mt-5 inline-block text-sm font-bold text-indigo-600 group-hover:text-indigo-800">
                {organizationsLoading
                  ? "Loading projects..."
                  : openingProjects
                    ? "Opening projects..."
                    : organizations.length === 0
                      ? "Get started →"
                      : "Open projects →"}
              </span>
            </button>
          </div>
        </div>

        <div className="mt-10">
          <div className="mb-5">
            <h2 className="text-xl font-bold text-slate-900">
              Your Account
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Manage your personal information and account preferences.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <Link
              href="/profile"
              className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-indigo-300 hover:shadow-lg sm:p-7"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-2xl">
                👤
              </div>

              <h3 className="mt-5 text-lg font-bold text-slate-900">
                My Profile
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                Update your name, job title, biography, and profile photo.
              </p>

              <span className="mt-5 inline-block text-sm font-bold text-indigo-600 group-hover:text-indigo-800">
                View profile →
              </span>
            </Link>

            <Link
              href="/settings"
              className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-indigo-300 hover:shadow-lg sm:p-7"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-2xl">
                ⚙️
              </div>

              <h3 className="mt-5 text-lg font-bold text-slate-900">
                Account Settings
              </h3>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                Change your password and manage your email notification preferences.
              </p>

              <span className="mt-5 inline-block text-sm font-bold text-indigo-600 group-hover:text-indigo-800">
                Manage settings →
              </span>
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
