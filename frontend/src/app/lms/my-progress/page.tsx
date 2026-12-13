"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Bookmark, Flame, Zap } from "lucide-react";
import { LMSHeader } from "@/components/lms/LMSHeader";
import { GlassCard, GlossyButton, ProgressBar } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
import type { LMSSiteSettings } from "@/lib/types";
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
  bookmarks: Array<{ id: number; lesson?: number; lesson_title: string; course_slug: string; personal_note: string }>;
  certificates: Array<{ certificate_code: string; course_title: string; overall_percentage: string }>;
}

export default function LMSMyProgressPage() {
  const dispatch = useAppDispatch();
  const { user, checked } = useAppSelector((s) => s.auth);
  const [siteSettings, setSiteSettings] = useState<LMSSiteSettings | null>(null);
  const [data, setData] = useState<ProgressDashboardDTO | null>(null);
  const [errMsg, setErrMsg] = useState("");

  useEffect(() => {
    void apiRequest<{ site_settings?: LMSSiteSettings }>("/api/v1/lms/bootstrap/").then((res) => {
      if (res.ok && res.data.site_settings) setSiteSettings(res.data.site_settings);
    });
  }, []);

  useEffect(() => {
    if (!user) return;
    setErrMsg("");
    void apiRequest<ProgressDashboardDTO & { detail?: string }>("/api/v1/lms/my-progress/").then((res) => {
      if (res.ok) {
        setData(res.data);
      } else if (res.status === 401) {
        dispatch(setAuthModalOpen(true));
      } else {
        setErrMsg(res.data.detail || "Unable to load your learning progress right now.");
      }
    });
  }, [user, dispatch]);

  const portfolioHome = siteSettings?.portfolio_home_url || "/";
  const profileUrl = portfolioHome === "/" ? "/profile" : `${portfolioHome.replace(/\/$/, "")}/profile`;
  const xpEnabled = siteSettings?.enable_xp_and_streak ?? true;

  return (
    <div className="min-h-screen">
      <LMSHeader siteSettings={siteSettings} />
      <main className="mx-auto w-full max-w-[1440px] space-y-6 px-3 py-6 sm:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">My Learning Progress</h1>
          <a href={profileUrl}>
            <GlossyButton variant="secondary">Edit Personal Profile</GlossyButton>
          </a>
        </div>

        {errMsg && (
          <GlassCard className="border-rose-500/40 bg-rose-500/10 text-sm text-rose-300">{errMsg}</GlassCard>
        )}

        {checked && !user ? (
          <GlassCard className="space-y-4 text-center">
            <p className="text-sm text-[var(--text-muted)]">Sign in with your email to view course completion percentages, exam retakes, and certificates.</p>
            <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>Sign In with Email</GlossyButton>
          </GlassCard>
        ) : data ? (
          <>
            <div className={`grid gap-4 ${xpEnabled ? "sm:grid-cols-3" : "sm:grid-cols-1"}`}>
              {xpEnabled && (
                <>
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
                </>
              )}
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
              {data.courses.length === 0 ? (
                <GlassCard className="space-y-3 text-sm text-[var(--text-muted)]">
                  <p>You have not started any courses yet.</p>
                  <Link href="/lms">
                    <GlossyButton variant="emerald">Explore Courses</GlossyButton>
                  </Link>
                </GlassCard>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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
              )}
            </section>

            <section id="certificates" className="space-y-4">
              <h2 className="text-xl font-bold text-[var(--text-heading)]">Certificates & Bookmarks</h2>
              {data.certificates.length === 0 && data.bookmarks.length === 0 ? (
                <GlassCard className="text-sm text-[var(--text-muted)]">
                  Complete courses to earn verifiable certificates or save study notes inside any lesson.
                </GlassCard>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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
                    <Link
                      key={bm.id}
                      href={bm.lesson ? `/lms/courses/${bm.course_slug}?lesson=${bm.lesson}` : `/lms/courses/${bm.course_slug}`}
                    >
                      <GlassCard className="flex items-center gap-3 transition hover:border-orange-400">
                        <Bookmark className="h-5 w-5 shrink-0 text-orange-400" />
                        <div>
                          <p className="font-semibold text-[var(--text-heading)]">{bm.lesson_title}</p>
                          {bm.personal_note && <p className="text-xs text-[var(--text-muted)]">{bm.personal_note}</p>}
                        </div>
                      </GlassCard>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : !errMsg ? (
          <GlassCard className="text-sm text-[var(--text-muted)]">Loading progress metrics...</GlassCard>
        ) : null}
      </main>
    </div>
  );
}
