import type { Metadata } from "next";
import { ScopedThemeWrapper } from "@/components/ui/ThemeToggle";
import { fetchLMSBootstrap } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const data = await fetchLMSBootstrap();
  return {
    title: data?.site_settings.lms_title || "Python Scientific & Physics LMS",
    description: data?.site_settings.hero_subtitle || "Python, AI, and Physics Learning Portal",
  };
}

export default async function LMSLayout({ children }: { children: React.ReactNode }) {
  const data = await fetchLMSBootstrap();
  const defaultTheme = data?.site_settings.default_theme || "dark";

  return (
    <ScopedThemeWrapper scope="lms" defaultTheme={defaultTheme}>
      {children}
    </ScopedThemeWrapper>
  );
}
