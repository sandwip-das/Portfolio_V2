import type { Metadata } from "next";
import { Providers } from "@/components/Providers";
import { fetchCoreBootstrap } from "@/lib/clientApi";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const bootstrap = await fetchCoreBootstrap();
  const settings = bootstrap?.site_settings;

  return {
    title: settings?.site_title || "Portfolio V2",
    description:
      settings?.seo_meta_description ||
      settings?.hero_description ||
      "Modular full-stack Portfolio, Technical Blog, and Python Scientific LMS.",
    keywords: settings?.seo_keywords || undefined,
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-950 text-slate-100 antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
