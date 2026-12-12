import type { Metadata } from "next";
import { cookies } from "next/headers";
import { BlogReaderClient, type BlogArticlePayload } from "@/components/blog/BlogReaderClient";
import { safeServerGet } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await safeServerGet<BlogArticlePayload>(`/api/v1/blog/posts/${slug}/`);
  return {
    title: article?.title || "Article",
    description: article?.excerpt || undefined,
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
  const article = await safeServerGet<BlogArticlePayload>(
    `/api/v1/blog/posts/${slug}/`,
    cookieHeader
  );
  return <BlogReaderClient initialArticle={article} />;
}
