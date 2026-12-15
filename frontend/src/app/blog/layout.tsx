import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ScopedThemeWrapper } from "@/components/ui/ThemeToggle";
import { resolveBlogTitle } from "@/lib/branding";
import { fetchBlogBootstrap } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const data = await fetchBlogBootstrap();
  const title = resolveBlogTitle(data?.site_settings.blog_title);
  const description = data?.site_settings.seo_meta_description || data?.site_settings.hero_subtitle || "My Blog";
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function BlogLayout({ children }: { children: React.ReactNode }) {
  const [data, cookieStore] = await Promise.all([fetchBlogBootstrap(), cookies()]);
  const cookieTheme = cookieStore.get("pv2_theme_blog")?.value;
  const defaultTheme: "dark" | "light" =
    cookieTheme === "light" || cookieTheme === "dark"
      ? cookieTheme
      : data?.site_settings.default_theme || "dark";

  return (
    <ScopedThemeWrapper scope="blog" defaultTheme={defaultTheme}>
      {children}
    </ScopedThemeWrapper>
  );
}
