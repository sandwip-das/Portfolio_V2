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
  const title = course?.title || "LMS Course";
  const description = course?.short_description || undefined;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "website",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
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

  const jsonLd = course
    ? {
        "@context": "https://schema.org",
        "@type": "Course",
        name: course.title,
        description: course.short_description,
        provider: {
          "@type": "Organization",
          name: bootstrap?.site_settings?.academy_name || "Portfolio V2 Academy",
        },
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
      <LMSCourseWorkspaceClient
        siteSettings={bootstrap?.site_settings ?? null}
        initialCourse={course}
      />
    </>
  );
}
