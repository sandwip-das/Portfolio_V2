import { cookies } from "next/headers";
import { LMSCatalogClient } from "@/components/lms/LMSCatalogClient";
import { fetchCoreBootstrap, fetchLMSBootstrap, safeServerGet } from "@/lib/clientApi";
import type { CourseSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function LMSHomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; course_type?: string; category?: string }>;
}) {
  const sp = await searchParams;
  const cookieHeader = (await cookies()).toString();
  const [bootstrap, coreBootstrap, coursesRes] = await Promise.all([
    fetchLMSBootstrap(),
    fetchCoreBootstrap(),
    safeServerGet<CourseSummary[] | { results?: CourseSummary[] }>("/api/v1/lms/courses/", cookieHeader),
  ]);
  const initialCourses = Array.isArray(coursesRes)
    ? coursesRes
    : coursesRes?.results ?? bootstrap?.featured_courses ?? [];

  const validType =
    sp.course_type === "free" || sp.course_type === "hybrid" || sp.course_type === "paid"
      ? sp.course_type
      : "all";

  return (
    <LMSCatalogClient
      siteSettings={bootstrap?.site_settings ?? null}
      categories={bootstrap?.categories ?? []}
      initialCourses={initialCourses}
      initialReviews={coreBootstrap?.reviews ?? []}
      initialQuery={sp.q || ""}
      initialType={validType}
      initialCategory={sp.category || ""}
    />
  );
}
