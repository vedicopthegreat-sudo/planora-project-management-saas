
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";

interface Invitation {
  id: number;
  organization: number;
  organization_name: string;
  email: string;
  role: "ADMIN" | "MEMBER";
  invited_by: number;
  token: string;
  status: string;
  created_at: string;
  expires_at: string;
}

export default function InvitationsPage() {
  const router = useRouter();

  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [processingToken, setProcessingToken] = useState<string | null>(null);

  const loadInvitations = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await apiFetch(
        "/api/organizations/my-invitations/"
      );

      if (response.status === 401) {
        setError("Please sign in to view your invitations.");
        return;
      }

      if (!response.ok) {
        throw new Error("Unable to load invitations.");
      }

      const data = await response.json();
      setInvitations(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  async function handleInvitation(
    token: string,
    action: "accept" | "decline"
  ) {
    setProcessingToken(token);
    setError("");
    setMessage("");

    try {
      const response = await apiFetch(
        `/api/organizations/invitations/${token}/${action}/`,
        { method: "POST" }
      );

      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setError("Please sign in before responding to this invitation.");
        return;
      }

      if (!response.ok) {
        throw new Error(
          data.detail ||
          data.message ||
          `Unable to ${action} this invitation.`
        );
      }

      if (action === "accept") {
        setMessage("Invitation accepted successfully.");

        const invitation = invitations.find(
          (item) => item.token === token
        );

        if (invitation?.organization) {
          router.push(`/organizations/${invitation.organization}`);
          return;
        }
      } else {
        setMessage("Invitation declined.");
      }

      await loadInvitations();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setProcessingToken(null);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
          <Link href="/dashboard" className="text-2xl font-bold">
            Planora
          </Link>

          <Link
            href="/dashboard"
            className="text-sm font-medium text-gray-600 hover:text-gray-900"
          >
            Back to Dashboard
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8">
          <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">
            Workspace
          </p>

          <h1 className="mt-2 text-3xl font-bold">
            My invitations
          </h1>

          <p className="mt-2 text-gray-600">
            View invitations you've received and choose whether to join an organization.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
            {error.includes("sign in") && (
              <p className="mt-2">
                <Link href="/" className="font-semibold underline">
                  Go to sign in
                </Link>
              </p>
            )}
          </div>
        )}

        {message && (
          <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {message}
          </div>
        )}

        {loading ? (
          <p className="py-10 text-center text-gray-500">
            Loading invitations...
          </p>
        ) : invitations.length === 0 ? (
          <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
            <div className="text-4xl">✉️</div>
            <h2 className="mt-4 text-lg font-semibold">
              No pending invitations
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              When someone invites you to an organization, it will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {invitations.map((invitation) => (
              <article
                key={invitation.id}
                className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="text-lg font-semibold">
                      {invitation.organization_name}
                    </h2>

                    <p className="mt-1 text-sm text-gray-600">
                      Invited email: {invitation.email}
                    </p>

                    <p className="mt-1 text-sm text-gray-600">
                      Role: {invitation.role}
                    </p>

                    <p className="mt-1 text-xs text-gray-500">
                      Expires:{" "}
                      {new Date(invitation.expires_at).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={() =>
                        handleInvitation(invitation.token, "accept")
                      }
                      disabled={processingToken !== null}
                      className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {processingToken === invitation.token
                        ? "Please wait..."
                        : "Accept"}
                    </button>

                    <button
                      onClick={() =>
                        handleInvitation(invitation.token, "decline")
                      }
                      disabled={processingToken !== null}
                      className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
