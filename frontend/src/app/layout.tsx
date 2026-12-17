import type { Metadata } from "next";
import { Dancing_Script, JetBrains_Mono, Outfit, Raleway, Roboto } from "next/font/google";
import { Providers } from "@/components/Providers";
import { fetchCoreBootstrap } from "@/lib/clientApi";
import "./globals.css";

const fontOutfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", display: "swap" });
const fontRaleway = Raleway({ subsets: ["latin"], variable: "--font-raleway", display: "swap" });
const fontRoboto = Roboto({ subsets: ["latin"], weight: ["300", "400", "500", "700", "900"], variable: "--font-roboto", display: "swap" });
const fontDancing = Dancing_Script({ subsets: ["latin"], variable: "--font-dancing", display: "swap" });
const fontJetBrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains-mono", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const bootstrap = await fetchCoreBootstrap();
  const settings = bootstrap?.site_settings;
  const title = settings?.site_title || "Portfolio V2";
  const description =
    settings?.seo_meta_description ||
    settings?.hero_description ||
    "Modular full-stack Portfolio, Technical Blog, and Python Scientific LMS.";
  const ogImage = settings?.seo_og_image || settings?.hero_profile_image || undefined;

  return {
    title,
    description,
    keywords: settings?.seo_keywords || undefined,
    icons: settings?.favicon ? { icon: settings.favicon } : undefined,
    openGraph: {
      title,
      description,
      type: "website",
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fontOutfit.variable} ${fontRaleway.variable} ${fontRoboto.variable} ${fontDancing.variable} ${fontJetBrains.variable}`}
    >
      <body className="min-h-screen bg-[#090b10] text-white antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
