
"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";

function InvitationLinkContent() {
  const params = useParams<{ token: string }>();
  const router = useRouter();

  const token = params.token;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function respond(action: "accept" | "decline") {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      const response = await apiFetch(
        `/api/organizations/invitations/${token}/${action}/`,
        { method: "POST" }
      );

      const data = await response.json().catch(() => ({}));

      if (response.status === 401) {
        setError(
          "Please sign in using the email address that received this invitation. After signing in, open this invitation link again."
        );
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
        setMessage("You have successfully joined the organization.");

        setTimeout(() => {
          router.push("/organizations");
        }, 1200);
      } else {
        setMessage("You have declined this invitation.");
      }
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

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-5 py-10">
      <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-sm">
        <Link href="/" className="text-2xl font-bold">
          Planora
        </Link>

        <div className="mt-8 text-center">
          <div className="text-5xl">✉️</div>

          <h1 className="mt-5 text-2xl font-bold">
            Organization invitation
          </h1>

          <p className="mt-3 text-sm leading-6 text-gray-600">
            You've been invited to join an organization on Planora.
            Choose whether you want to accept or decline this invitation.
          </p>
        </div>

        {error && (
          <div className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
            {error.includes("sign in") && (
              <p className="mt-3">
                <Link href="/" className="font-semibold underline">
                  Go to sign in
                </Link>
              </p>
            )}
          </div>
        )}

        {message && (
          <div className="mt-6 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {message}
          </div>
        )}

        <div className="mt-8 flex flex-col gap-3">
          <button
            onClick={() => respond("accept")}
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Please wait..." : "Accept invitation"}
          </button>

          <button
            onClick={() => respond("decline")}
            disabled={loading}
            className="w-full rounded-lg border border-gray-300 px-5 py-3 font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Decline invitation
          </button>
        </div>
      </div>
    </main>
  );
}

export default function InvitationLinkPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-gray-50">
          <p className="text-sm text-gray-600">
            Loading invitation...
          </p>
        </main>
      }
    >
      <InvitationLinkContent />
    </Suspense>
  );
}
