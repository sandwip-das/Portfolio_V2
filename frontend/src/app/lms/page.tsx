import { LMSCatalogClient } from "@/components/lms/LMSCatalogClient";
import { fetchLMSBootstrap, safeServerGet } from "@/lib/clientApi";
import type { CourseSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function LMSHomePage() {
  const [bootstrap, courses] = await Promise.all([
    fetchLMSBootstrap(),
    safeServerGet<CourseSummary[]>("/api/v1/lms/courses/"),
  ]);

  return (
    <LMSCatalogClient
      siteSettings={bootstrap?.site_settings ?? null}
      categories={bootstrap?.categories ?? []}
      initialCourses={courses ?? bootstrap?.featured_courses ?? []}
    />
  );
}
