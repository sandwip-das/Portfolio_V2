import type { Metadata } from "next";
import { cookies } from "next/headers";
import { BlogReaderClient, type BlogArticlePayload } from "@/components/blog/BlogReaderClient";
import { resolveBlogTitle } from "@/lib/branding";
import { fetchBlogBootstrap, safeServerGet } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [bootstrap, article] = await Promise.all([
    fetchBlogBootstrap(),
    safeServerGet<BlogArticlePayload>(`/api/v1/blog/posts/${slug}/`),
  ]);
  const mainTitle = resolveBlogTitle(bootstrap?.site_settings?.blog_title);
  const ogTitle = article?.title || mainTitle;
  const description = article?.excerpt || bootstrap?.site_settings?.hero_subtitle || undefined;
  return {
    title: mainTitle,
    description,
    openGraph: {
      title: ogTitle,
      description,
      type: "article",
      images: article?.cover_image ? [{ url: article.cover_image }] : undefined,
    },
    twitter: {
      card: article?.cover_image ? "summary_large_image" : "summary",
      title: ogTitle,
      description,
      images: article?.cover_image ? [article.cover_image] : undefined,
    },
  };
}

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const [bootstrap, article] = await Promise.all([
    fetchBlogBootstrap(),
    safeServerGet<BlogArticlePayload>(`/api/v1/blog/posts/${slug}/`, cookieHeader),
  ]);
  const jsonLd = article
    ? {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        headline: article.title,
        description: article.excerpt,
        image: article.cover_image || undefined,
        author: article.author_name ? { "@type": "Person", name: article.author_name } : undefined,
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <BlogReaderClient
        initialArticle={article}
        siteSettings={bootstrap?.site_settings ?? null}
      />
    </>
  );
}
