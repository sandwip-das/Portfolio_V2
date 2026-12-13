import type { Metadata } from "next";
import { ScopedThemeWrapper } from "@/components/ui/ThemeToggle";
import { resolveBlogTitle } from "@/lib/branding";
import { fetchBlogBootstrap } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const data = await fetchBlogBootstrap();
  const title = resolveBlogTitle(data?.site_settings.blog_title);
  return {
    title,
    description: data?.site_settings.seo_meta_description || data?.site_settings.hero_subtitle || "My Blog",
  };
}

export default async function BlogLayout({ children }: { children: React.ReactNode }) {
  const data = await fetchBlogBootstrap();
  const defaultTheme = data?.site_settings.default_theme || "dark";

  return (
    <ScopedThemeWrapper scope="blog" defaultTheme={defaultTheme}>
      {children}
    </ScopedThemeWrapper>
  );
}
