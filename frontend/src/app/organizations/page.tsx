
"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";

interface Organization {
  id: number;
  name: string;
  slug: string;
  created_by: number | null;
  created_at: string;
  updated_at: string;
}

export default function OrganizationsPage() {
  const router = useRouter();

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationName, setOrganizationName] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadOrganizations() {
    setError("");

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
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrganizations();
  }, []);

  function createSlug(name: string): string {
    return name
      .trim()
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  async function handleCreateOrganization(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError("");
    setSuccess("");

    const trimmedName = organizationName.trim();

    if (!trimmedName) {
      setError("Please enter an organization name.");
      return;
    }

    const slug = createSlug(trimmedName);

    if (!slug) {
      setError(
        "Please use an organization name containing English letters or numbers."
      );
      return;
    }

    setCreating(true);

    try {
      const response = await apiFetch("/api/organizations/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: trimmedName,
          slug,
        }),
      });

      if (response.status === 401) {
        router.replace("/");
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        const detail =
          data.slug?.[0] ||
          data.name?.[0] ||
          data.detail ||
          "Unable to create the organization.";

        throw new Error(detail);
      }

      setOrganizations((current) => [data, ...current]);
      setOrganizationName("");
      setSuccess("Organization created successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setCreating(false);
    }
  }

  function openOrganization(organizationId: number) {
    router.push(`/organizations/${organizationId}`);
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm font-medium text-slate-600">
          Loading organizations...
        </p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <h1 className="text-2xl font-extrabold tracking-tight text-indigo-600">
            Planora
          </h1>

          <button
            onClick={() => router.push("/dashboard")}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Back to Dashboard
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-6 py-12">
        <div className="mb-10">
          <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600">
            Workspace management
          </p>

          <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Your organizations
          </h2>

          <p className="mt-3 text-slate-600">
            Create and manage the organizations you belong to.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mb-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700"
          >
            {success}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-1">
            <h3 className="text-lg font-bold text-slate-900">
              Create an organization
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              Create a workspace for your team, projects, and tasks.
            </p>

            <form
              onSubmit={handleCreateOrganization}
              className="mt-6 space-y-4"
            >
              <div>
                <label
                  htmlFor="organizationName"
                  className="mb-2 block text-sm font-medium text-slate-700"
                >
                  Organization name
                </label>

                <input
                  id="organizationName"
                  type="text"
                  value={organizationName}
                  onChange={(event) =>
                    setOrganizationName(event.target.value)
                  }
                  placeholder="e.g. Acme Technologies"
                  maxLength={255}
                  required
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? "Creating..." : "Create organization"}
              </button>
            </form>
          </div>

          <div className="lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Your workspaces
              </h3>

              <span className="rounded-full bg-indigo-50 px-3 py-1 text-sm font-semibold text-indigo-700">
                {organizations.length}{" "}
                {organizations.length === 1
                  ? "organization"
                  : "organizations"}
              </span>
            </div>

            {organizations.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
                <h4 className="text-lg font-semibold text-slate-800">
                  No organizations yet
                </h4>

                <p className="mt-2 text-sm text-slate-500">
                  Create your first organization to start building
                  your workspace.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {organizations.map((organization) => (
                  <button
                    key={organization.id}
                    type="button"
                    onClick={() => openOrganization(organization.id)}
                    aria-label={`Open ${organization.name} workspace`}
                    className="block w-full rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-indigo-300 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h4 className="text-lg font-bold text-slate-900">
                          {organization.name}
                        </h4>

                        <p className="mt-1 text-sm text-slate-500">
                          {organization.slug}
                        </p>
                      </div>

                      <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                        Organization
                      </span>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                      <p className="text-xs text-slate-400">
                        Created{" "}
                        {new Date(
                          organization.created_at
                        ).toLocaleDateString()}
                      </p>

                      <span className="text-sm font-semibold text-indigo-600">
                        Open workspace →
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
