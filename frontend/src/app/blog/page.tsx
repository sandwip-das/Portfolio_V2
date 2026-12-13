import { cookies } from "next/headers";
import { BlogCatalogClient } from "@/components/blog/BlogCatalogClient";
import { fetchBlogBootstrap, safeServerGet } from "@/lib/clientApi";
import type { BlogPostSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function BlogPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; tag?: string; saved?: string }>;
}) {
  const sp = await searchParams;
  const cookieHeader = (await cookies()).toString();
  const [bootstrap, postsRes] = await Promise.all([
    fetchBlogBootstrap(),
    safeServerGet<{ results: BlogPostSummary[]; next?: string | null }>("/api/v1/blog/posts/", cookieHeader),
  ]);

  return (
    <BlogCatalogClient
      siteSettings={bootstrap?.site_settings ?? null}
      categories={bootstrap?.categories ?? []}
      tags={bootstrap?.tags ?? []}
      initialPosts={postsRes?.results ?? bootstrap?.featured_posts ?? []}
      initialHasMore={Boolean(postsRes?.next)}
      initialQuery={sp.q || ""}
      initialCategory={sp.category || ""}
      initialTag={sp.tag || ""}
      initialSaved={sp.saved === "1" || sp.saved === "true"}
    />
  );
}
