import type {
  BackendHealth,
  BlogPostSummary,
  BlogSiteSettings,
  CoreBootstrapResponse,
  CourseSummary,
  LMSSiteSettings,
} from "./types";

export function getServerApiBaseUrl(): string {
  return (
    process.env.INTERNAL_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://localhost:8000"
  ).replace(/\/$/, "");
}

export function getClientApiBaseUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000").replace(/\/$/, "");
  if (typeof window !== "undefined") {
    try {
      const parsed = new URL(raw);
      const currentHost = window.location.hostname;
      // Keep local cookie site aligned between 127.0.0.1 and localhost
      if (currentHost === "127.0.0.1" && parsed.hostname === "localhost") {
        parsed.hostname = "127.0.0.1";
        return parsed.toString().replace(/\/$/, "");
      }
      if (currentHost === "localhost" && parsed.hostname === "127.0.0.1") {
        parsed.hostname = "localhost";
        return parsed.toString().replace(/\/$/, "");
      }
    } catch {
      // Fallback cleanly to configured base URL
    }
  }
  return raw;
}

function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(new RegExp(`(^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : "";
}

let cachedCsrfToken = "";

export async function ensureCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh) {
    const existing = readCookie("csrftoken") || cachedCsrfToken;
    if (existing) return existing;
  }
  try {
    const res = await fetch(`${getClientApiBaseUrl()}/api/v1/auth/csrf/`, {
      credentials: "include",
    });
    if (res.ok) {
      const data = (await res.json()) as { csrfToken?: string };
      cachedCsrfToken = data.csrfToken || readCookie("csrftoken");
      return cachedCsrfToken;
    }
  } catch {
    // Ignore transient network errors
  }
  return "";
}

async function tryRefreshSession(): Promise<boolean> {
  try {
    const csrf = await ensureCsrfToken();
    const res = await fetch(`${getClientApiBaseUrl()}/api/v1/auth/refresh/`, {
      method: "POST",
      credentials: "include",
      headers: csrf ? { "X-CSRFToken": csrf } : undefined,
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { rawUrl?: boolean } = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const { rawUrl, headers: customHeaders, method = "GET", ...rest } = options;
  const url = rawUrl ? path : `${getClientApiBaseUrl()}${path}`;
  const isMutation = !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());

  const execute = async (forceFreshCsrf = false) => {
    const headers = new Headers(customHeaders);
    const sanitizedBody =
      typeof rest.body === "string" ? rest.body.replace(/\0/g, "") : rest.body;
    if (!headers.has("Content-Type") && !(sanitizedBody instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }
    if (isMutation) {
      const csrf = await ensureCsrfToken(forceFreshCsrf);
      if (csrf) headers.set("X-CSRFToken", csrf);
    }

    return fetch(url, {
      method,
      credentials: "include",
      headers,
      ...rest,
      body: sanitizedBody,
    });
  };

  let res = await execute(false);

  // Retry once if CSRF cookie rotated/missing on mutation
  if (res.status === 403 && isMutation && !rawUrl) {
    res = await execute(true);
  }

  // Silently refresh expired access JWT when pv2_refresh is still valid
  const isAuthBypass =
    path.startsWith("/api/v1/auth/login/") ||
    path.startsWith("/api/v1/auth/register/") ||
    path.startsWith("/api/v1/auth/refresh/") ||
    path.startsWith("/api/v1/auth/verify-otp/") ||
    path.startsWith("/api/v1/auth/logout/");
  if (res.status === 401 && !rawUrl && !isAuthBypass) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      res = await execute(false);
    }
  }

  if (res.status === 204) {
    return { ok: true, status: 204, data: {} as T };
  }

  const json = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data: json };
}

export function formatApiError(data: unknown, fallback: string): string {
  if (!data || typeof data !== "object") return fallback;
  const obj = data as Record<string, unknown>;
  if (typeof obj.detail === "string" && obj.detail) return obj.detail;
  const source = (obj.errors && typeof obj.errors === "object" ? obj.errors : obj) as Record<string, unknown>;
  if (Array.isArray(source) && source.length > 0) return String(source[0]);
  const parts: string[] = [];
  for (const [k, v] of Object.entries(source)) {
    if (Array.isArray(v) && v.length > 0) {
      parts.push(`${k.replace(/_/g, " ")}: ${String(v[0])}`);
    } else if (typeof v === "string" && v) {
      parts.push(v);
    }
  }
  return parts.length ? parts.join(" • ") : fallback;
}

export async function safeServerGet<T>(path: string, cookieHeader?: string): Promise<T | null> {
  try {
    const res = await fetch(`${getServerApiBaseUrl()}${path}`, {
      cache: "no-store",
      headers: cookieHeader ? { cookie: cookieHeader } : undefined,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const fetchBackendHealth = () => safeServerGet<BackendHealth>("/api/v1/health/");
export const fetchCoreBootstrap = () => safeServerGet<CoreBootstrapResponse>("/api/v1/core/bootstrap/");
export const fetchBlogBootstrap = () =>
  safeServerGet<{
    site_settings: BlogSiteSettings;
    categories: Array<{ id: number; name: string; slug: string; badge_color: string }>;
    tags: Array<{ id: number; name: string; slug: string }>;
    featured_posts: BlogPostSummary[];
  }>("/api/v1/blog/bootstrap/");
export const fetchLMSBootstrap = () =>
  safeServerGet<{
    site_settings: LMSSiteSettings;
    categories: Array<{ id: number; name: string; slug: string; icon_class: string }>;
    languages: Array<{ id: number; name: string; runtime_identifier: string }>;
    python_libraries: Array<{ id: number; display_name: string; package_name: string; description: string }>;
    featured_courses: CourseSummary[];
  }>("/api/v1/lms/bootstrap/");
