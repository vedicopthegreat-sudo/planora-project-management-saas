
const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "development"
    ? "http://localhost:8000"
    : "")
).replace(/\/+$/, "");

async function getCsrfToken(): Promise<string> {
  const response = await fetch(`${API_URL}/api/auth/csrf/`, {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Unable to initialize security. HTTP ${response.status}`
    );
  }

  const data: { csrfToken?: string } = await response.json();

  if (!data.csrfToken) {
    throw new Error("CSRF token not received. Please refresh the page.");
  }

  return data.csrfToken;
}

async function refreshAccessToken(): Promise<boolean> {
  try {
    const csrfToken = await getCsrfToken();

    const response = await fetch(
      `${API_URL}/api/auth/token/refresh/`,
      {
        method: "POST",
        credentials: "include",
        headers: {
          "X-CSRFToken": csrfToken,
        },
        cache: "no-store",
      }
    );

    return response.ok;
  } catch (error) {
    console.error("Token refresh failed:", error);
    return false;
  }
}

function isSafeMethod(method: string): boolean {
  return ["GET", "HEAD", "OPTIONS", "TRACE"].includes(method);
}

function shouldRefreshToken(path: string): boolean {
  return ![
    "/api/auth/login/",
    "/api/auth/register/",
    "/api/auth/logout/",
    "/api/auth/token/refresh/",
  ].some((endpoint) => path.includes(endpoint));
}

export async function apiFetch(
  path: string,
  options: RequestInit = {}
): Promise<Response> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers);

  if (!isSafeMethod(method)) {
    const csrfToken = await getCsrfToken();
    headers.set("X-CSRFToken", csrfToken);
  }

  const requestOptions: RequestInit = {
    ...options,
    method,
    headers,
    credentials: "include",
  };

  let response = await fetch(`${API_URL}${path}`, requestOptions);

  if (response.status === 401 && shouldRefreshToken(path)) {
    const refreshed = await refreshAccessToken();

    if (refreshed) {
      response = await fetch(`${API_URL}${path}`, requestOptions);
    }
  }

  return response;
}
