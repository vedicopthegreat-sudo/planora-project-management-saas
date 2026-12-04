
import { apiFetch } from "@/lib/api";

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  full_name: string;
  job_title: string;
  bio: string;
  avatar: string | null;
  email_notifications_enabled: boolean;
  email_task_assigned: boolean;
  email_task_comments: boolean;
  email_mentions: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProfileUpdate {
  full_name?: string;
  job_title?: string;
  bio?: string;
  avatar?: File;
}

async function getErrorMessage(response: Response): Promise<string> {
  try {
    const data = await response.json();

    if (typeof data.detail === "string") {
      return data.detail;
    }

    if (typeof data.error === "string") {
      return data.error;
    }

    const firstError = Object.values(data).flat()[0];

    if (typeof firstError === "string") {
      return firstError;
    }
  } catch {
    // Use the default message below.
  }

  return `Request failed (${response.status}). Please try again.`;
}

export async function getUserProfile(): Promise<UserProfile> {
  const response = await apiFetch("/api/auth/profile/details/");

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  return response.json();
}

export async function updateUserProfile(
  updates: ProfileUpdate
): Promise<UserProfile> {
  const formData = new FormData();

  if (updates.full_name !== undefined) {
    formData.append("full_name", updates.full_name);
  }

  if (updates.job_title !== undefined) {
    formData.append("job_title", updates.job_title);
  }

  if (updates.bio !== undefined) {
    formData.append("bio", updates.bio);
  }

  if (updates.avatar) {
    formData.append("avatar", updates.avatar);
  }

  const response = await apiFetch("/api/auth/profile/details/", {
    method: "PATCH",
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  return response.json();
}
