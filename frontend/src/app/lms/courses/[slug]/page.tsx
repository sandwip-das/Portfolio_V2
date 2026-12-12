import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LMSCourseWorkspaceClient, type CourseOutlinePayload } from "@/components/lms/LMSCourseWorkspaceClient";
import { fetchLMSBootstrap, safeServerGet } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const course = await safeServerGet<CourseOutlinePayload>(`/api/v1/lms/courses/${slug}/`);
  return {
    title: course?.title || "LMS Course",
    description: course?.short_description || undefined,
  };
}

export default async function LMSCoursePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const cookieStore = await cookies();
  const [bootstrap, course] = await Promise.all([
    fetchLMSBootstrap(),
    safeServerGet<CourseOutlinePayload>(`/api/v1/lms/courses/${slug}/`, cookieStore.toString()),
  ]);

  return (
    <LMSCourseWorkspaceClient
      siteSettings={bootstrap?.site_settings ?? null}
      initialCourse={course}
    />
  );
}
