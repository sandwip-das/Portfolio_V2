const DEFAULT_LMS_NAMES = new Set([
  "",
  "python scientific & physics lms",
  "scientific computing academy",
  "scientific lms",
  "python & scientific lms",
  "portfolio v2 academy",
]);

const DEFAULT_BLOG_NAMES = new Set([
  "",
  "technical blog",
  "editorial blog",
]);

export function resolveLMSTitle(raw?: string | null): string {
  const cleaned = (raw || "").trim();
  if (DEFAULT_LMS_NAMES.has(cleaned.toLowerCase())) {
    return "Learn with Sandwip";
  }
  return cleaned;
}

export function resolveBlogTitle(raw?: string | null): string {
  const cleaned = (raw || "").trim();
  if (DEFAULT_BLOG_NAMES.has(cleaned.toLowerCase())) {
    return "My Blog";
  }
  return cleaned;
}

export function resolvePortalLandingPath(scope: "blog" | "lms"): string {
  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase();
    const blogHost = (process.env.NEXT_PUBLIC_BLOG_HOST || "").split(":")[0].trim().toLowerCase();
    const lmsHost = (process.env.NEXT_PUBLIC_LMS_HOST || "").split(":")[0].trim().toLowerCase();
    if (scope === "blog" && ((blogHost && host === blogHost) || host.startsWith("blog."))) {
      return "/";
    }
    if (scope === "lms" && ((lmsHost && host === lmsHost) || host.startsWith("lms."))) {
      return "/";
    }
  }
  return `/${scope}`;
}
