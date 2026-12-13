import { PortfolioExperience } from "@/components/portfolio/PortfolioExperience";
import { fetchBlogBootstrap, fetchCoreBootstrap, fetchLMSBootstrap } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [coreData, blogData, lmsData] = await Promise.all([
    fetchCoreBootstrap(),
    fetchBlogBootstrap(),
    fetchLMSBootstrap(),
  ]);

  const settings = coreData?.site_settings;
  const jsonLd = settings
    ? {
        "@context": "https://schema.org",
        "@type": "Person",
        name: settings.hero_name || settings.brand_name,
        url: settings.app_base_url,
        description: settings.seo_meta_description || settings.hero_description,
        sameAs: (coreData?.social_links ?? []).map((s) => s.profile_url).filter(Boolean),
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
      <PortfolioExperience
        bootstrap={coreData}
        blogPosts={blogData?.featured_posts ?? []}
        lmsCourses={lmsData?.featured_courses ?? []}
      />
    </>
  );
}
