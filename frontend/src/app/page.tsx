
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";

export default function Home() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);

  // Check whether the user already has an authenticated session.
  useEffect(() => {
    let active = true;

    async function verifySession() {
      try {
        const response = await apiFetch("/api/auth/profile/", {
          method: "GET",
        });

        if (!active) return;

        if (response.ok) {
          window.location.replace("/dashboard");
          return;
        }

        setCheckingSession(false);
      } catch (err) {
        console.error("Session verification failed:", err);

        if (active) {
          setCheckingSession(false);
        }
      }
    }

    verifySession();

    return () => {
      active = false;
    };
  }, []);

  async function handleRegister(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setLoading(true);
    setError("");

    try {
      const response = await apiFetch("/api/auth/register/", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          username: username.trim(),
          email: email.trim(),
          password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMessage =
          typeof data === "object" && data !== null
            ? Object.entries(data)
                .map(([field, value]) => {
                  const details = Array.isArray(value)
                    ? value.join(", ")
                    : typeof value === "object" && value !== null
                      ? JSON.stringify(value)
                      : String(value);

                  return `${field}: ${details}`;
                })
                .join(" | ")
            : "Registration failed.";

        throw new Error(
          errorMessage || "Registration failed. Please try again."
        );
      }

      // Registration automatically authenticates the new user.
      window.location.assign("/dashboard");
    } catch (err) {
      console.error("Registration error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to Planora. Please try again."
      );

      setLoading(false);
    }
  }

  const inputClassName =
    "w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none transition-all duration-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100";

  // Explain Render's free-tier cold-start behavior during session verification.
  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
        <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60 sm:p-10">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.8}
                stroke="currentColor"
                className="h-6 w-6 text-indigo-600"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 15a4 4 0 0 0 4 4h10a4 4 0 0 0 1-7.874A6 6 0 0 0 6.26 9.16 4 4 0 0 0 3 15Z"
                />
              </svg>
            </div>

            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Waking up the backend server...
              </h1>
              <p className="mt-1 text-xs font-medium text-slate-400">
                Planora by Oxiva Studio
              </p>
            </div>
          </div>

          <div className="space-y-4 text-sm leading-7 text-slate-600">
            <p>
              Planora's backend is hosted on{" "}
              <strong className="font-semibold text-slate-900">
                Render's free-tier infrastructure
              </strong>
              , which automatically spins down services after periods of inactivity.
            </p>

            <p>
              When you access Planora after such a period, Render needs
              to restart the backend instance before it can handle
              incoming API requests.
            </p>

            <p>
              This infrastructure-level cold start can significantly
              increase initial response times.{" "}
              <strong className="font-semibold text-slate-900">
                The delay is a consequence of Render's free-tier hosting
                limitations, rather than the application's frontend
                loading process.
              </strong>
            </p>

            <p>
              Thank you for your patience while the backend server starts.
            </p>
          </div>

          <div className="mt-7 flex items-center gap-3 rounded-xl bg-slate-50 p-4">
            <svg
              className="h-5 w-5 shrink-0 animate-spin text-indigo-600"
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
            >
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4Z"
              />
            </svg>

            <p className="text-xs font-medium text-slate-500">
              Waiting for Render backend to become available...
            </p>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60 sm:p-10">

        {/* Brand */}
        <div className="mb-9 text-center">
          <h1 className="text-4xl font-extrabold tracking-tight text-indigo-600">
            Planora
          </h1>

          <p className="mt-2 text-sm font-medium text-slate-500">
            Plan better. Work smarter. Achieve more.
          </p>
        </div>

        {/* Heading */}
        <div className="mb-7">
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Create your account
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Get started with Planora today.
          </p>
        </div>

        {/* Registration Form */}
        <form onSubmit={handleRegister} className="space-y-5">

          {/* Username */}
          <div>
            <label
              htmlFor="username"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Username
            </label>

            <input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your username"
              className={inputClassName}
              required
            />
          </div>

          {/* Email */}
          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Email address
            </label>

            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className={inputClassName}
              required
            />
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Password
            </label>

            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a password"
              className={inputClassName}
              required
              minLength={8}
            />

            <p className="mt-2 text-xs text-slate-400">
              Password must contain at least 8 characters.
            </p>
          </div>

          {/* Error */}
          {error && (
            <p
              role="alert"
              className="break-words rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700"
            >
              {error}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3.5 text-sm font-semibold text-white shadow-md shadow-indigo-200 transition-all duration-200 hover:bg-indigo-700 hover:shadow-lg focus:outline-none focus:ring-4 focus:ring-indigo-200 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Creating account..." : "Create account"}
          </button>
        </form>

        {/* Sign In Link */}
        <p className="mt-6 text-center text-sm font-medium text-slate-500">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-indigo-600 transition-colors hover:text-indigo-700"
          >
            Sign in
          </Link>
        </p>

        {/* Footer */}
        <div className="mt-8 border-t border-slate-100 pt-6 text-center">
          <p className="text-xs font-medium text-slate-400">
            © 2026 Planora by Oxiva Studio
          </p>
        </div>
      </div>
    </main>
  );
}
