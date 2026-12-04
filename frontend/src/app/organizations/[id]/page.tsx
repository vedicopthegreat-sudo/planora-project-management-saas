
"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";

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

type Role = "OWNER" | "ADMIN" | "MEMBER";

interface Member {
  id: number;
  user: number;
  username: string;
  email: string;
  organization: number;
  role: Role;
  joined_at: string;
}

interface Invitation {
  id: number;
  organization: number;
  organization_name: string;
  email: string;
  role: "ADMIN" | "MEMBER";
  invited_by: number;
  status: string;
  created_at: string;
  expires_at: string;
}

const fieldClass =
  "w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 outline-none [color-scheme:light] focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

const selectClass =
  "rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 [color-scheme:light] focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100";

async function readError(response: Response): Promise<string> {
  try {
    const data = await response.json();

    if (typeof data.detail === "string") return data.detail;
    if (typeof data.email === "string") return data.email;
    if (typeof data.name === "string") return data.name;

    return "Something went wrong. Please try again.";
  } catch {
    return "Something went wrong. Please try again.";
  }
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

function OrganizationWorkspaceContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const organizationId = params.id;

  const [user, setUser] = useState<UserProfile | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [saving, setSaving] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"ADMIN" | "MEMBER">("MEMBER");

  const [organizationName, setOrganizationName] = useState("");
  const [organizationSlug, setOrganizationSlug] = useState("");

  const [selectedRoles, setSelectedRoles] = useState<Record<number, Role>>({});
  const [transferUserId, setTransferUserId] = useState("");

  const currentMembership = members.find(
    (member) => member.user === user?.id
  );

  const currentRole = currentMembership?.role;

  const isOwner = currentRole === "OWNER";
  const isAdmin = currentRole === "ADMIN";
  const canManage = isOwner || isAdmin;

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [profileResponse, organizationResponse, membersResponse] =
        await Promise.all([
          apiFetch("/api/auth/profile/"),
          apiFetch(`/api/organizations/${organizationId}/`),
          apiFetch(`/api/organizations/${organizationId}/members/`),
        ]);

      if (
        profileResponse.status === 401 ||
        organizationResponse.status === 401 ||
        membersResponse.status === 401
      ) {
        router.replace("/");
        return;
      }

      if (!profileResponse.ok) {
        throw new Error("Unable to load your account information.");
      }

      if (!organizationResponse.ok) {
        throw new Error(await readError(organizationResponse));
      }

      if (!membersResponse.ok) {
        throw new Error(await readError(membersResponse));
      }

      const profileData: UserProfile = await profileResponse.json();
      const organizationData: Organization =
        await organizationResponse.json();
      const membersData: Member[] = await membersResponse.json();

      setUser(profileData);
      setOrganization(organizationData);
      setOrganizationName(organizationData.name);
      setOrganizationSlug(organizationData.slug);
      setMembers(membersData);

      const myMembership = membersData.find(
        (member) => member.user === profileData.id
      );

      if (
        myMembership?.role === "OWNER" ||
        myMembership?.role === "ADMIN"
      ) {
        const invitationsResponse = await apiFetch(
          `/api/organizations/${organizationId}/invitations/`
        );

        if (invitationsResponse.ok) {
          const invitationData: Invitation[] =
            await invitationsResponse.json();

          setInvitations(invitationData);
        } else {
          setInvitations([]);
        }
      } else {
        setInvitations([]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load this organization."
      );
    } finally {
      setLoading(false);
    }
  }, [organizationId, router]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  async function handleInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!inviteEmail.trim()) {
      setError("Please enter an email address.");
      return;
    }

    setSaving(true);

    try {
      const response = await apiFetch(
        `/api/organizations/${organizationId}/invitations/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: inviteEmail.trim().toLowerCase(),
            role: inviteRole,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const data = await response.json();

      setInviteEmail("");
      setInviteRole("MEMBER");
      setSuccess(data.message || "Invitation created successfully.");

      await loadWorkspace();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send invitation."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRoleUpdate(member: Member) {
    const newRole = selectedRoles[member.user];

    if (!newRole || newRole === member.role) return;

    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        `/api/organizations/${organizationId}/members/${member.user}/`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ role: newRole }),
        }
      );

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setSuccess(`${member.username}'s role was updated.`);
      await loadWorkspace();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update member role."
      );
    }
  }

  async function handleRemoveMember(member: Member) {
    const confirmed = window.confirm(
      `Are you sure you want to remove ${member.username} from this organization?`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        `/api/organizations/${organizationId}/members/${member.user}/`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setSuccess(`${member.username} was removed from the organization.`);
      await loadWorkspace();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove member."
      );
    }
  }

  async function handleCancelInvitation(invitationId: number) {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this invitation?"
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        `/api/organizations/${organizationId}/invitations/${invitationId}/`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setSuccess("Invitation cancelled successfully.");
      await loadWorkspace();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to cancel invitation."
      );
    }
  }

  async function handleOrganizationUpdate(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!organizationName.trim() || !organizationSlug.trim()) {
      setError("Organization name and slug are required.");
      return;
    }

    setSaving(true);

    try {
      const response = await apiFetch(
        `/api/organizations/${organizationId}/`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: organizationName.trim(),
            slug: organizationSlug.trim(),
          }),
        }
      );

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const updatedOrganization: Organization = await response.json();

      setOrganization(updatedOrganization);
      setOrganizationName(updatedOrganization.name);
      setOrganizationSlug(updatedOrganization.slug);
      setSuccess("Organization updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update organization."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteOrganization() {
    const confirmed = window.confirm(
      `Are you sure you want to permanently delete "${organization?.name}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setError("");

    try {
      const response = await apiFetch(
        `/api/organizations/${organizationId}/`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      router.push("/organizations");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete organization."
      );
    }
  }

  async function handleTransferOwnership() {
    if (!transferUserId) {
      setError("Please select a member.");
      return;
    }

    const selectedMember = members.find(
      (member) => member.user === Number(transferUserId)
    );

    if (!selectedMember) {
      setError("Selected member could not be found.");
      return;
    }

    const confirmed = window.confirm(
      `Transfer ownership of ${organization?.name} to ${selectedMember.username}? You will no longer be the owner.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    try {
      const response = await apiFetch(
        `/api/organizations/${organizationId}/transfer-ownership/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            user_id: Number(transferUserId),
          }),
        }
      );

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setTransferUserId("");
      setSuccess("Organization ownership transferred successfully.");
      await loadWorkspace();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to transfer ownership."
      );
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm font-medium text-slate-600">
          Loading organization workspace...
        </p>
      </main>
    );
  }

  if (!organization) {
    return (
      <main className="min-h-screen bg-slate-100 px-6 py-12">
        <div className="mx-auto max-w-3xl rounded-2xl bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            Unable to open organization
          </h1>

          <p className="mt-3 text-sm text-red-600">
            {error || "This organization could not be found."}
          </p>

          <button
            onClick={() => router.push("/organizations")}
            className="mt-6 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Back to organizations
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <h1 className="text-2xl font-extrabold tracking-tight text-indigo-600">
            Planora
          </h1>

          <button
            onClick={() => router.push("/dashboard")}
            className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-200"
          >
            Back to Dashboard
          </button>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-10">
        <button
          onClick={() => router.push("/organizations")}
          className="mb-6 text-sm font-semibold text-indigo-600 hover:text-indigo-800"
        >
          ← All organizations
        </button>

        {/* Organization summary card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-sm font-semibold text-indigo-600">
            ORGANIZATION WORKSPACE
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-3xl font-bold text-slate-900">
                {organization.name}
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                Organization slug: {organization.slug}
              </p>
            </div>

            {currentRole && (
              <span className="rounded-full bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700">
                Your role: {currentRole}
              </span>
            )}
          </div>

          <div className="mt-6 grid gap-4 border-t border-slate-100 pt-6 sm:grid-cols-2">
            <div>
              <p className="text-sm text-slate-500">Created</p>
              <p className="mt-1 font-medium text-slate-900">
                {formatDate(organization.created_at)}
              </p>
            </div>

            <div>
              <p className="text-sm text-slate-500">Members</p>
              <p className="mt-1 font-medium text-slate-900">
                {members.length}
              </p>
            </div>
          </div>
        </div>

        {/* Projects & Tasks navigation */}
        <section className="mt-6 rounded-2xl border border-indigo-100 bg-white p-7 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-indigo-600">
                PROJECT MANAGEMENT
              </p>

              <h3 className="mt-2 text-xl font-bold text-slate-900">
                Projects & Tasks
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Create projects, organize tasks, assign team members and track
                progress across your organization.
              </p>
            </div>

            <button
              onClick={() =>
                router.push(`/organizations/${organizationId}/projects`)
              }
              className="rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              Open projects →
            </button>
          </div>
        </section>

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

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h3 className="text-xl font-bold text-slate-900">
              Members
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              People who belong to this organization.
            </p>

            <div className="mt-6 space-y-4">
              {members.map((member) => {
                const canManageThisMember =
                  canManage &&
                  member.role !== "OWNER" &&
                  (isOwner || member.role === "MEMBER");

                return (
                  <div
                    key={member.id}
                    className="rounded-xl border border-slate-200 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {member.username}
                          {member.user === user?.id ? " (You)" : ""}
                        </p>

                        <p className="mt-1 text-sm text-slate-500">
                          {member.email}
                        </p>

                        <p className="mt-2 text-xs text-slate-400">
                          Joined {formatDate(member.joined_at)}
                        </p>
                      </div>

                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {member.role}
                      </span>
                    </div>

                    {canManageThisMember && (
                      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                        <select
                          value={selectedRoles[member.user] || member.role}
                          onChange={(event) =>
                            setSelectedRoles((previous) => ({
                              ...previous,
                              [member.user]: event.target.value as Role,
                            }))
                          }
                          className={selectClass}
                        >
                          <option value="MEMBER">Member</option>
                          {isOwner && (
                            <option value="ADMIN">Admin</option>
                          )}
                        </select>

                        <button
                          onClick={() => handleRoleUpdate(member)}
                          disabled={
                            !selectedRoles[member.user] ||
                            selectedRoles[member.user] === member.role
                          }
                          className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Update role
                        </button>

                        <button
                          onClick={() => handleRemoveMember(member)}
                          className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-100"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {members.length === 0 && (
                <p className="text-sm text-slate-500">
                  No members found.
                </p>
              )}
            </div>
          </section>

          {canManage && (
            <section className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
              <h3 className="text-xl font-bold text-slate-900">
                Invite members
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                Invite people to join this organization.
              </p>

              <form onSubmit={handleInvite} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="inviteEmail"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Email address
                  </label>

                  <input
                    id="inviteEmail"
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(event) => setInviteEmail(event.target.value)}
                    placeholder="person@example.com"
                    className={fieldClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="inviteRole"
                    className="mb-2 block text-sm font-semibold text-slate-700"
                  >
                    Organization role
                  </label>

                  <select
                    id="inviteRole"
                    value={inviteRole}
                    onChange={(event) =>
                      setInviteRole(event.target.value as "ADMIN" | "MEMBER")
                    }
                    className={fieldClass}
                  >
                    <option value="MEMBER">Member</option>
                    {isOwner && <option value="ADMIN">Admin</option>}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? "Sending..." : "Send invitation"}
                </button>
              </form>

              <div className="mt-8 border-t border-slate-100 pt-6">
                <h4 className="font-bold text-slate-900">
                  Pending invitations
                </h4>

                <div className="mt-4 space-y-3">
                  {invitations
                    .filter((invitation) => invitation.status === "PENDING")
                    .map((invitation) => (
                      <div
                        key={invitation.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">
                            {invitation.email}
                          </p>

                          <p className="mt-1 text-xs text-slate-500">
                            {invitation.role} · Expires{" "}
                            {formatDate(invitation.expires_at)}
                          </p>
                        </div>

                        <button
                          onClick={() =>
                            handleCancelInvitation(invitation.id)
                          }
                          className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-100"
                        >
                          Cancel
                        </button>
                      </div>
                    ))}

                  {invitations.filter(
                    (invitation) => invitation.status === "PENDING"
                  ).length === 0 && (
                    <p className="text-sm text-slate-500">
                      No pending invitations.
                    </p>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>

        {canManage && (
          <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h3 className="text-xl font-bold text-slate-900">
              Organization settings
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Update your organization information.
            </p>

            <form
              onSubmit={handleOrganizationUpdate}
              className="mt-6 grid gap-4 md:grid-cols-2"
            >
              <div>
                <label
                  htmlFor="organizationName"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Organization name
                </label>

                <input
                  id="organizationName"
                  value={organizationName}
                  onChange={(event) =>
                    setOrganizationName(event.target.value)
                  }
                  required
                  className={fieldClass}
                />
              </div>

              <div>
                <label
                  htmlFor="organizationSlug"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Organization slug
                </label>

                <input
                  id="organizationSlug"
                  value={organizationSlug}
                  onChange={(event) =>
                    setOrganizationSlug(event.target.value)
                  }
                  required
                  className={fieldClass}
                />
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </form>
          </section>
        )}

        {isOwner && (
          <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <h3 className="text-xl font-bold text-slate-900">
              Transfer ownership
            </h3>

            <p className="mt-2 text-sm text-slate-500">
              Transfer this organization to another existing member.
              You will no longer be its owner.
            </p>

            <div className="mt-5 flex flex-wrap gap-3">
              <select
                value={transferUserId}
                onChange={(event) => setTransferUserId(event.target.value)}
                className={`${selectClass} min-w-64`}
              >
                <option value="">Select a member</option>

                {members
                  .filter((member) => member.role !== "OWNER")
                  .map((member) => (
                    <option key={member.user} value={member.user}>
                      {member.username} ({member.role})
                    </option>
                  ))}
              </select>

              <button
                onClick={handleTransferOwnership}
                disabled={!transferUserId}
                className="rounded-lg bg-amber-500 px-5 py-3 text-sm font-semibold text-white hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Transfer ownership
              </button>
            </div>
          </section>
        )}

        {isOwner && (
          <section className="mt-8 rounded-2xl border border-red-200 bg-white p-7 shadow-sm">
            <h3 className="text-xl font-bold text-slate-900">
              Organization deletion
            </h3>

            <p className="mt-2 text-sm text-slate-600">
              Permanently remove this organization and its associated
              organization data. This action cannot be undone.
            </p>

            <button
              onClick={handleDeleteOrganization}
              className="mt-5 rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white hover:bg-red-700"
            >
              Delete organization
            </button>
          </section>
        )}
      </section>
    </main>
  );
}

export default function OrganizationWorkspacePage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-slate-50">
          <p className="text-sm font-medium text-slate-600">
            Loading organization workspace...
          </p>
        </main>
      }
    >
      <OrganizationWorkspaceContent />
    </Suspense>
  );
}
