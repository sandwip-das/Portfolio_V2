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
  return (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000").replace(/\/$/, "");
}

function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(new RegExp(`(^|;\\s*)${name}=([^;]+)`));
  return match ? decodeURIComponent(match[2]) : "";
}

export async function ensureCsrfToken(): Promise<string> {
  const existing = readCookie("csrftoken");
  if (existing) return existing;
  try {
    const res = await fetch(`${getClientApiBaseUrl()}/api/v1/auth/csrf/`, {
      credentials: "include",
    });
    if (res.ok) {
      const data = (await res.json()) as { csrfToken?: string };
      return data.csrfToken || readCookie("csrftoken");
    }
  } catch {
    // Ignore transient network errors
  }
  return "";
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { rawUrl?: boolean } = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const { rawUrl, headers: customHeaders, method = "GET", ...rest } = options;
  const url = rawUrl ? path : `${getClientApiBaseUrl()}${path}`;
  const isMutation = !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());

  const headers = new Headers(customHeaders);
  if (!headers.has("Content-Type") && !(rest.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (isMutation) {
    const csrf = await ensureCsrfToken();
    if (csrf) headers.set("X-CSRFToken", csrf);
  }

  const res = await fetch(url, {
    method,
    credentials: "include",
    headers,
    ...rest,
  });

  if (res.status === 204) {
    return { ok: true, status: 204, data: {} as T };
  }

  const json = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data: json };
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
