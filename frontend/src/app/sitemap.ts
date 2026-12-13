import type { MetadataRoute } from "next";
import { fetchBlogBootstrap, fetchLMSBootstrap } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const entries: MetadataRoute.Sitemap = [
    { url: `${siteUrl}/`, changeFrequency: "weekly", priority: 1.0 },
    { url: `${siteUrl}/blog`, changeFrequency: "daily", priority: 0.9 },
    { url: `${siteUrl}/lms`, changeFrequency: "daily", priority: 0.9 },
  ];

  const [blogData, lmsData] = await Promise.all([fetchBlogBootstrap(), fetchLMSBootstrap()]);
  for (const post of blogData?.featured_posts ?? []) {
    entries.push({ url: `${siteUrl}/blog/${post.slug}`, changeFrequency: "weekly", priority: 0.8 });
  }
  for (const course of lmsData?.featured_courses ?? []) {
    entries.push({ url: `${siteUrl}/lms/courses/${course.slug}`, changeFrequency: "weekly", priority: 0.8 });
  }
  return entries;
}
