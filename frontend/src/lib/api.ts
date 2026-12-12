export interface BackendHealth {
  status: string;
  service: string;
  database?: {
    connected: boolean;
    engine: string;
  };
}

export interface CoreSiteSettings {
  app_base_url: string;
  blog_app_url: string;
  lms_app_url: string;
  is_publicly_accessible: boolean;
  site_title: string;
  brand_name: string;
  nav_name: string;
  hero_greeting: string;
  hero_name: string;
  hero_tagline: string;
  hero_description: string;
  hero_primary_cta_text: string;
  hero_secondary_cta_text: string;
  blog_preview_title: string;
  blog_preview_description: string;
  blog_preview_cta_text: string;
  lms_preview_title: string;
  lms_preview_description: string;
  lms_preview_cta_text: string;
  contact_heading: string;
  contact_sub_heading: string;
  footer_copyright: string;
  seo_meta_description: string;
  seo_keywords: string;
}

export interface NavbarMenuItem {
  id: number;
  name: string;
  target_type: "section" | "internal" | "external";
  target_identifier: string;
  open_in_new_tab: boolean;
  display_order: number;
}

export interface CoreBootstrapResponse {
  site_settings: CoreSiteSettings;
  navbar_menus: NavbarMenuItem[];
  projects: Array<{ id: number; title: string; slug: string; description: string }>;
  services: Array<{ id: number; title: string; short_summary: string }>;
  reviews: Array<{ id: number; reviewer_name: string; rating: number; comment: string }>;
}

export function getServerApiBaseUrl(): string {
  return (
    process.env.INTERNAL_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://localhost:8000"
  ).replace(/\/$/, "");
}

export async function fetchBackendHealth(): Promise<BackendHealth | null> {
  try {
    const res = await fetch(`${getServerApiBaseUrl()}/api/v1/health/`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as BackendHealth;
  } catch {
    return null;
  }
}

export async function fetchCoreBootstrap(): Promise<CoreBootstrapResponse | null> {
  try {
    const res = await fetch(`${getServerApiBaseUrl()}/api/v1/core/bootstrap/`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as CoreBootstrapResponse;
  } catch {
    return null;
  }
}
