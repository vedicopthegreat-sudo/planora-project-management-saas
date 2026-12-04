
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

async function getCsrfToken(): Promise<string> {
  const response = await fetch(`${API_URL}/api/auth/csrf/`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Unable to initialize secure registration.");
  }

  const match = document.cookie.match(/(?:^|; )csrftoken=([^;]+)/);

  if (!match) {
    throw new Error("CSRF token not found. Please refresh the page.");
  }

  return decodeURIComponent(match[1]);
}

async function checkExistingSession(): Promise<boolean> {
  const profileResponse = await fetch(`${API_URL}/api/auth/profile/`, {
    method: "GET",
    credentials: "include",
  });

  if (profileResponse.ok) {
    return true;
  }

  if (profileResponse.status !== 401) {
    return false;
  }

  // Access token may have expired. Try refreshing it.
  try {
    const csrfToken = await getCsrfToken();

    const refreshResponse = await fetch(
      `${API_URL}/api/auth/token/refresh/`,
      {
        method: "POST",
        credentials: "include",
        headers: {
          "X-CSRFToken": csrfToken,
        },
      }
    );

    if (!refreshResponse.ok) {
      return false;
    }

    // Verify that the refreshed access token works.
    const retryResponse = await fetch(
      `${API_URL}/api/auth/profile/`,
      {
        method: "GET",
        credentials: "include",
      }
    );

    return retryResponse.ok;
  } catch {
    return false;
  }
}

export default function Home() {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      const authenticated = await checkExistingSession();

      if (!active) return;

      if (authenticated) {
        window.location.replace("/dashboard");
      } else {
        setCheckingSession(false);
      }
    }

    verifySession();

    return () => {
      active = false;
    };
  }, []);

  async function handleRegister(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setError("");

    try {
      const csrfToken = await getCsrfToken();

      const response = await fetch(`${API_URL}/api/auth/register/`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken,
        },
        body: JSON.stringify({
          username,
          email,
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
                    : String(value);

                  return `${field}: ${details}`;
                })
                .join(" | ")
            : "Registration failed.";

        throw new Error(errorMessage || "Registration failed.");
      }

      // Registration automatically authenticates the new user.
      window.location.assign("/dashboard");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Registration failed."
      );
      setLoading(false);
    }
  }

  const inputClassName =
    "w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 outline-none transition-all duration-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100";

  // Don't show registration until session checking is complete.
  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100">
        <p className="text-sm font-medium text-slate-500">
          Checking your Planora session...
        </p>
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
