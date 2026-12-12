"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Bookmark, Flame, Zap } from "lucide-react";
import { LMSHeader } from "@/components/lms/LMSHeader";
import { GlassCard, GlossyButton, ProgressBar } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
import { setAuthModalOpen, useAppDispatch, useAppSelector } from "@/store/store";

interface ProgressDashboardDTO {
  stats: { total_xp: number; current_streak_days: number; longest_streak_days: number };
  courses: Array<{
    course_id: number;
    course_title: string;
    course_slug: string;
    access_tier: string;
    completion_percentage: string;
    exam_attempts: Array<{
      assessment_title: string;
      attempt_number: number;
      max_attempts: number;
      score_percentage: string;
      passed: boolean;
      grading_status: string;
    }>;
    certificate_code: string | null;
  }>;
  bookmarks: Array<{ id: number; lesson_title: string; course_slug: string; personal_note: string }>;
  certificates: Array<{ certificate_code: string; course_title: string; overall_percentage: string }>;
}

export default function LMSMyProgressPage() {
  const dispatch = useAppDispatch();
  const { user, checked } = useAppSelector((s) => s.auth);
  const [data, setData] = useState<ProgressDashboardDTO | null>(null);

  useEffect(() => {
    if (user) {
      void apiRequest<ProgressDashboardDTO>("/api/v1/lms/my-progress/").then((res) => {
        if (res.ok) setData(res.data);
      });
    }
  }, [user]);

  return (
    <div className="min-h-screen">
      <LMSHeader siteSettings={null} />
      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">My Learning Progress</h1>
          <Link href="/profile">
            <GlossyButton variant="secondary">Edit Personal Profile</GlossyButton>
          </Link>
        </div>

        {checked && !user ? (
          <GlassCard className="space-y-4 text-center">
            <p className="text-sm text-[var(--text-muted)]">Sign in with your email to view course completion percentages, exam retakes, and certificates.</p>
            <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>Sign In with Email</GlossyButton>
          </GlassCard>
        ) : data ? (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <GlassCard className="flex items-center gap-3">
                <Zap className="h-8 w-8 text-amber-400" />
                <div>
                  <p className="text-xs text-[var(--text-muted)]">Total XP</p>
                  <p className="text-2xl font-bold text-[var(--text-heading)]">{data.stats.total_xp}</p>
                </div>
              </GlassCard>
              <GlassCard className="flex items-center gap-3">
                <Flame className="h-8 w-8 text-orange-500" />
                <div>
                  <p className="text-xs text-[var(--text-muted)]">Current Streak</p>
                  <p className="text-2xl font-bold text-[var(--text-heading)]">{data.stats.current_streak_days} days</p>
                </div>
              </GlassCard>
              <GlassCard className="flex items-center gap-3">
                <Award className="h-8 w-8 text-emerald-400" />
                <div>
                  <p className="text-xs text-[var(--text-muted)]">Certificates Earned</p>
                  <p className="text-2xl font-bold text-[var(--text-heading)]">{data.certificates.length}</p>
                </div>
              </GlassCard>
            </div>

            <section className="space-y-4">
              <h2 className="text-xl font-bold text-[var(--text-heading)]">Enrolled Courses</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {data.courses.map((c) => (
                  <GlassCard key={c.course_id} className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-[var(--text-heading)]">{c.course_title}</h3>
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] uppercase">{c.access_tier}</span>
                    </div>
                    <ProgressBar value={Number(c.completion_percentage)} label="Course Completion" />

                    {c.exam_attempts.length > 0 && (
                      <div className="space-y-1 text-xs">
                        {c.exam_attempts.map((att, idx) => (
                          <div key={idx} className="flex justify-between text-[var(--text-muted)]">
                            <span>{att.assessment_title} (Attempt {att.attempt_number}/{att.max_attempts})</span>
                            <span>{att.grading_status === "pending_review" ? "Pending Review" : `${att.score_percentage}%`}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      <Link href={`/lms/courses/${c.course_slug}`}>
                        <GlossyButton variant="emerald">Continue Learning</GlossyButton>
                      </Link>
                      {c.certificate_code && (
                        <Link href={`/lms/verify/${c.certificate_code}`}>
                          <GlossyButton variant="secondary">View Certificate</GlossyButton>
                        </Link>
                      )}
                    </div>
                  </GlassCard>
                ))}
              </div>
            </section>

            <section id="certificates" className="space-y-4">
              <h2 className="text-xl font-bold text-[var(--text-heading)]">Certificates & Bookmarks</h2>
              <div className="grid gap-4 md:grid-cols-2">
                {data.certificates.map((cert) => (
                  <Link key={cert.certificate_code} href={`/lms/verify/${cert.certificate_code}`}>
                    <GlassCard className="flex items-center justify-between border-emerald-500/40">
                      <div>
                        <p className="text-xs font-semibold text-emerald-400">{cert.certificate_code}</p>
                        <p className="font-bold text-[var(--text-heading)]">{cert.course_title}</p>
                      </div>
                      <span className="text-lg font-extrabold text-emerald-400">{cert.overall_percentage}%</span>
                    </GlassCard>
                  </Link>
                ))}
                {data.bookmarks.map((bm) => (
                  <Link key={bm.id} href={`/lms/courses/${bm.course_slug}`}>
                    <GlassCard className="flex items-center gap-3">
                      <Bookmark className="h-5 w-5 text-orange-400" />
                      <div>
                        <p className="font-semibold text-[var(--text-heading)]">{bm.lesson_title}</p>
                        {bm.personal_note && <p className="text-xs text-[var(--text-muted)]">{bm.personal_note}</p>}
                      </div>
                    </GlassCard>
                  </Link>
                ))}
              </div>
            </section>
          </>
        ) : (
          <GlassCard className="text-sm text-[var(--text-muted)]">Loading progress metrics...</GlassCard>
        )}
      </main>
    </div>
  );
}
