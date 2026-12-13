import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LMSCourseWorkspaceClient, type CourseOutlinePayload } from "@/components/lms/LMSCourseWorkspaceClient";
import { resolveLMSTitle } from "@/lib/branding";
import { fetchLMSBootstrap, safeServerGet } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [bootstrap, course] = await Promise.all([
    fetchLMSBootstrap(),
    safeServerGet<CourseOutlinePayload>(`/api/v1/lms/courses/${slug}/`),
  ]);
  const mainTitle = resolveLMSTitle(bootstrap?.site_settings?.lms_title);
  const courseTitle = course?.title || mainTitle;
  const description = course?.short_description || bootstrap?.site_settings?.hero_subtitle || undefined;
  return {
    title: mainTitle,
    description,
    openGraph: {
      title: courseTitle,
      description,
      type: "website",
    },
    twitter: {
      card: "summary",
      title: courseTitle,
      description,
    },
  };
}

export default async function LMSCoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lesson?: string }>;
}) {
  const [{ slug }, sp, cookieStore] = await Promise.all([params, searchParams, cookies()]);
  const [bootstrap, course] = await Promise.all([
    fetchLMSBootstrap(),
    safeServerGet<CourseOutlinePayload>(`/api/v1/lms/courses/${slug}/`, cookieStore.toString()),
  ]);

  const jsonLd = course
    ? {
        "@context": "https://schema.org",
        "@type": "Course",
        name: course.title,
        description: course.short_description,
        provider: {
          "@type": "Organization",
          name: resolveLMSTitle(bootstrap?.site_settings?.academy_name),
        },
      }
    : null;

  const initialLessonId = sp.lesson && /^\d+$/.test(sp.lesson) ? Number(sp.lesson) : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <LMSCourseWorkspaceClient
        siteSettings={bootstrap?.site_settings ?? null}
        courses={bootstrap?.featured_courses ?? []}
        initialCourse={course}
        initialLessonId={initialLessonId}
      />
    </>
  );
}
