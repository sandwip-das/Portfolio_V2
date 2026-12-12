import { PortfolioExperience } from "@/components/portfolio/PortfolioExperience";
import { fetchBlogBootstrap, fetchCoreBootstrap, fetchLMSBootstrap } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [coreData, blogData, lmsData] = await Promise.all([
    fetchCoreBootstrap(),
    fetchBlogBootstrap(),
    fetchLMSBootstrap(),
  ]);

  return (
    <PortfolioExperience
      bootstrap={coreData}
      blogPosts={blogData?.featured_posts ?? []}
      lmsCourses={lmsData?.featured_courses ?? []}
    />
  );
}
