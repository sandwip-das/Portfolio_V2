import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { ScopedThemeWrapper } from "@/components/ui/ThemeToggle";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Portfolio CRM",
  robots: { index: false, follow: false },
};

export default async function ObscuredAdminLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ adminSlug: string }>;
}) {
  const { adminSlug } = await params;
  const expectedSlug = (process.env.CUSTOM_ADMIN_ROUTE || "").trim().replace(/^\/|\/$/g, "");

  if (!expectedSlug || adminSlug !== expectedSlug) {
    notFound();
  }

  const cookieStore = await cookies();
  const cookieTheme = cookieStore.get("pv2_theme_admin")?.value;
  const defaultTheme: "dark" | "light" =
    cookieTheme === "light" || cookieTheme === "dark" ? cookieTheme : "dark";

  return (
    <ScopedThemeWrapper scope="admin" defaultTheme={defaultTheme}>
      {children}
    </ScopedThemeWrapper>
  );
}
