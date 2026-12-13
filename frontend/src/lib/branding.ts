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
