
"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  getUserProfile,
  updateUserProfile,
  type UserProfile,
} from "@/lib/profile";

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-950 placeholder:text-slate-400 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100 disabled:text-slate-800";

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState("");
  const [jobTitle, setJobTitle] = useState("");
  const [bio, setBio] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const data = await getUserProfile();

        if (!active) return;

        // Defensive normalization: never pass undefined to controlled inputs.
        const safeProfile = {
          ...data,
          username: data.username ?? "",
          email: data.email ?? "",
          full_name: data.full_name ?? "",
          job_title: data.job_title ?? "",
          bio: data.bio ?? "",
          avatar: data.avatar ?? null,
        };

        setProfile(safeProfile);
        setFullName(safeProfile.full_name);
        setJobTitle(safeProfile.job_title);
        setBio(safeProfile.bio);
        setAvatarPreview(safeProfile.avatar || "");
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your profile."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadProfile();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (avatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file.");
      event.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError("Your profile photo must be smaller than 5 MB.");
      event.target.value = "";
      return;
    }

    setError("");
    setSuccess("");
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const updated = await updateUserProfile({
        full_name: fullName.trim(),
        job_title: jobTitle.trim(),
        bio: bio.trim(),
        ...(avatarFile ? { avatar: avatarFile } : {}),
      });

      const safeUpdated = {
        ...updated,
        username: updated.username ?? profile?.username ?? "",
        email: updated.email ?? profile?.email ?? "",
        full_name: updated.full_name ?? "",
        job_title: updated.job_title ?? "",
        bio: updated.bio ?? "",
        avatar: updated.avatar ?? null,
      };

      setProfile(safeUpdated);
      setFullName(safeUpdated.full_name);
      setJobTitle(safeUpdated.job_title);
      setBio(safeUpdated.bio);
      setAvatarFile(null);
      setAvatarPreview(safeUpdated.avatar || "");
      setSuccess("Your profile has been saved successfully.");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save your profile."
      );
    } finally {
      setSaving(false);
    }
  }

  const initials = (fullName || profile?.username || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-600" />
          <p className="mt-4 text-sm font-medium text-slate-600">
            Loading your profile...
          </p>
        </div>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5">
        <div className="w-full max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-950">
            Unable to open your profile
          </h1>
          <p className="mt-3 text-sm text-red-600">
            {error || "Please try again."}
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-flex rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Back to dashboard
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Link
            href="/dashboard"
            className="text-2xl font-black tracking-tight text-indigo-600"
          >
            Planora<span className="text-slate-950">.</span>
          </Link>

          <nav className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/dashboard"
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Dashboard
            </Link>
            <Link
              href="/profile"
              className="rounded-lg bg-indigo-50 px-3 py-2 text-sm font-semibold text-indigo-700"
            >
              My Profile
            </Link>
            <Link
              href="/settings"
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              Settings
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-10 sm:px-8">
        <div className="mb-8">
          <p className="text-xs font-bold tracking-widest text-indigo-600">
            ACCOUNT MANAGEMENT
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">
            My Profile
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Manage your personal information and how your teammates see you.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <h2 className="text-lg font-bold text-slate-950">
                Profile photo
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Choose a photo to personalize your Planora account.
              </p>
            </div>

            <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              {avatarPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarPreview}
                  alt="Your profile"
                  className="h-24 w-24 rounded-full border-4 border-indigo-50 object-cover"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-indigo-50 bg-indigo-100 text-2xl font-bold text-indigo-800">
                  {initials}
                </div>
              )}

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50"
                >
                  Choose photo
                </button>
                <p className="mt-2 text-xs text-slate-500">
                  Image formats supported. Maximum file size: 5 MB.
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <h2 className="text-lg font-bold text-slate-950">
                Personal information
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Keep your account details up to date.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="username"
                  className="mb-2 block text-sm font-semibold text-slate-900"
                >
                  Username
                </label>
                <input
                  id="username"
                  type="text"
                  value={profile.username ?? ""}
                  disabled
                  readOnly
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Username cannot be changed here.
                </p>
              </div>

              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-semibold text-slate-900"
                >
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  value={profile.email ?? ""}
                  disabled
                  readOnly
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Email cannot be changed here.
                </p>
              </div>

              <div>
                <label
                  htmlFor="fullName"
                  className="mb-2 block text-sm font-semibold text-slate-900"
                >
                  Full name
                </label>
                <input
                  id="fullName"
                  type="text"
                  maxLength={150}
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Enter your full name"
                  className={inputClass}
                />
              </div>

              <div>
                <label
                  htmlFor="jobTitle"
                  className="mb-2 block text-sm font-semibold text-slate-900"
                >
                  Job title
                </label>
                <input
                  id="jobTitle"
                  type="text"
                  maxLength={150}
                  value={jobTitle}
                  onChange={(event) => setJobTitle(event.target.value)}
                  placeholder="e.g. Software Developer"
                  className={inputClass}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="bio"
                  className="mb-2 block text-sm font-semibold text-slate-900"
                >
                  About you
                </label>
                <textarea
                  id="bio"
                  rows={5}
                  maxLength={500}
                  value={bio}
                  onChange={(event) => setBio(event.target.value)}
                  placeholder="Write a short introduction about yourself..."
                  className={`${inputClass} resize-y`}
                />
                <p className="mt-1 text-right text-xs text-slate-500">
                  {bio.length}/500 characters
                </p>
              </div>
            </div>
          </section>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
            >
              {error}
            </div>
          )}

          {success && (
            <div
              role="status"
              className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-800"
            >
              {success}
            </div>
          )}

          <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <Link
              href="/dashboard"
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-center text-sm font-semibold text-slate-800 hover:bg-slate-100"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-7 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving changes..." : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
