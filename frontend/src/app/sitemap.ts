import type { MetadataRoute } from "next";
import { safeServerGet } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

interface SlugItem {
  slug: string;
  updated_at?: string;
}

interface PaginatedResponse {
  results?: SlugItem[];
  next?: string | null;
}

async function fetchAllSlugs(initialPath: string): Promise<SlugItem[]> {
  const collected: SlugItem[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const data = await safeServerGet<PaginatedResponse | SlugItem[]>(`${initialPath}?page=${page}`);
    if (!data) break;
    if (Array.isArray(data)) {
      collected.push(...data);
      break;
    }
    const items = data.results || [];
    collected.push(...items);
    if (!data.next || items.length === 0) break;
  }
  return collected;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, changeFrequency: "weekly", priority: 1.0 },
    { url: `${siteUrl}/blog`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/lms`, changeFrequency: "daily", priority: 0.9 },
  ];

  const [posts, courses] = await Promise.all([
    fetchAllSlugs("/api/v1/blog/posts/"),
    fetchAllSlugs("/api/v1/lms/courses/"),
  ]);

  for (const post of posts) {
    entries.push({ url: `${siteUrl}/blog/${post.slug}`, changeFrequency: "weekly", priority: 0.8 });
  }
  for (const course of courses) {
    entries.push({ url: `${siteUrl}/lms/courses/${course.slug}`, changeFrequency: "weekly", priority: 0.8 });
  }
  return entries;
}
