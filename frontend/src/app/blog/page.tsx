import { BlogCatalogClient } from "@/components/blog/BlogCatalogClient";
import { fetchBlogBootstrap, safeServerGet } from "@/lib/clientApi";
import type { BlogPostSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BlogPage() {
  const [bootstrap, postsRes] = await Promise.all([
    fetchBlogBootstrap(),
    safeServerGet<{ results: BlogPostSummary[] }>("/api/v1/blog/posts/"),
  ]);

  return (
    <BlogCatalogClient
      siteSettings={bootstrap?.site_settings ?? null}
      categories={bootstrap?.categories ?? []}
      tags={bootstrap?.tags ?? []}
      initialPosts={postsRes?.results ?? bootstrap?.featured_posts ?? []}
    />
  );
}
