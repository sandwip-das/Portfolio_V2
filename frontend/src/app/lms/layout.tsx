import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ScopedThemeWrapper } from "@/components/ui/ThemeToggle";
import { resolveLMSTitle } from "@/lib/branding";
import { fetchLMSBootstrap } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const data = await fetchLMSBootstrap();
  const title = resolveLMSTitle(data?.site_settings.lms_title);
  const description = data?.site_settings.hero_subtitle || "Python, AI, and Physics Learning Portal";
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function LMSLayout({ children }: { children: React.ReactNode }) {
  const [data, cookieStore] = await Promise.all([fetchLMSBootstrap(), cookies()]);
  const cookieTheme = cookieStore.get("pv2_theme_lms")?.value;
  const defaultTheme: "dark" | "light" =
    cookieTheme === "light" || cookieTheme === "dark"
      ? cookieTheme
      : data?.site_settings.default_theme || "dark";

  return (
    <ScopedThemeWrapper scope="lms" defaultTheme={defaultTheme}>
      {children}
    </ScopedThemeWrapper>
  );
}
