"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  BookOpen,
  Bookmark,
  CheckCircle2,
  Flame,
  GraduationCap,
  Heart,
  ShoppingBag,
  User as UserIcon,
  Zap,
} from "lucide-react";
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
  wishlist_count?: number;
  cart_count?: number;
}

export default function LMSMyProgressPage() {
  const dispatch = useAppDispatch();
  const { user, checked } = useAppSelector((s) => s.auth);
  const lmsUser = user && (user.has_lms_access ?? true) ? user : null;
  const [siteSettings, setSiteSettings] = useState<LMSSiteSettings | null>(null);
  const [data, setData] = useState<ProgressDashboardDTO | null>(null);
  const [errMsg, setErrMsg] = useState("");

  useEffect(() => {
    void apiRequest<{ site_settings?: LMSSiteSettings }>("/api/v1/lms/bootstrap/").then((res) => {
      if (res.ok && res.data.site_settings) setSiteSettings(res.data.site_settings);
    });
  }, []);

  useEffect(() => {
    if (!lmsUser) return;
    setErrMsg("");
    void apiRequest<ProgressDashboardDTO & { detail?: string }>("/api/v1/lms/my-progress/").then((res) => {
      if (res.ok) {
        setData(res.data);
      } else if (res.status === 401 || res.status === 403) {
        dispatch(setAuthModalOpen(true));
      } else {
        setErrMsg(res.data.detail || "Unable to load your learning progress right now.");
      }
    });
  }, [lmsUser, dispatch]);

  const portfolioHome = siteSettings?.portfolio_home_url || "/";
  const profileUrl = portfolioHome === "/" ? "/profile" : `${portfolioHome.replace(/\/$/, "")}/profile`;
  const xpEnabled = siteSettings?.enable_xp_and_streak ?? true;
  const fullName = lmsUser
    ? `${lmsUser.first_name || ""} ${lmsUser.last_name || ""}`.trim() || lmsUser.username
    : "";

  return (
    <div className="min-h-screen">
      <LMSHeader siteSettings={siteSettings} />
      <main className="mx-auto w-full max-w-[1440px] space-y-6 px-[22px] py-6 sm:px-[26px]">
        {errMsg && (
          <GlassCard className="border-rose-500/40 bg-rose-500/10 text-sm text-rose-300">{errMsg}</GlassCard>
        )}

        {checked && !lmsUser ? (
          <GlassCard className="space-y-4 py-12 text-center">
            <GraduationCap className="mx-auto h-12 w-12 text-emerald-400" />
            <h1 className="text-2xl font-extrabold text-[var(--text-heading)]">LMS Learner Dashboard</h1>
            <p className="mx-auto max-w-md text-sm text-[var(--text-muted)]">
              Sign in or register an LMS Learner account with your email to access your course progress bars, test marks, wishlist, cart, and certificates.
            </p>
            <GlossyButton variant="emerald" onClick={() => dispatch(setAuthModalOpen(true))}>
              Sign In / Create LMS Account
            </GlossyButton>
          </GlassCard>
        ) : data && lmsUser ? (
          <>
            {/* Pathfinder-Inspired Personal Learner Header */}
            <GlassCard className="flex flex-col justify-between gap-6 border-emerald-500/30 p-6 lg:flex-row lg:items-center">
              <div className="flex items-center gap-4">
                {lmsUser.profile?.profile_picture ? (
                  <img
                    src={lmsUser.profile.profile_picture}
                    alt={fullName}
                    className="h-16 w-16 rounded-2xl border-2 border-emerald-500/40 object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-2xl font-extrabold text-white">
                    {fullName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-extrabold text-[var(--text-heading)] sm:text-2xl">{fullName}</h1>
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                      @{lmsUser.username}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">
                    {[
                      lmsUser.profile?.profession,
                      lmsUser.profile?.organization,
                      lmsUser.profile?.highest_degree,
                      lmsUser.email,
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link href="/lms/wishlist">
                  <GlossyButton variant="secondary" className="min-h-[38px] px-3.5 py-1.5 text-xs">
                    <Heart className="h-3.5 w-3.5 text-pink-500" />
                    <span>Wishlist ({data.wishlist_count ?? 0})</span>
                  </GlossyButton>
                </Link>
                <Link href="/lms/cart">
                  <GlossyButton variant="secondary" className="min-h-[38px] px-3.5 py-1.5 text-xs">
                    <ShoppingBag className="h-3.5 w-3.5 text-orange-400" />
                    <span>Cart ({data.cart_count ?? 0})</span>
                  </GlossyButton>
                </Link>
                <a href={profileUrl}>
                  <GlossyButton variant="emerald" className="min-h-[38px] px-3.5 py-1.5 text-xs">
                    <UserIcon className="h-3.5 w-3.5" />
                    <span>Edit Profile</span>
                  </GlossyButton>
                </a>
              </div>
            </GlassCard>

            {/* Telemetry Cards */}
            <div className={`grid gap-4 ${xpEnabled ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2"}`}>
              <GlassCard className="flex items-center gap-3">
                <BookOpen className="h-8 w-8 text-sky-400" />
                <div>
                  <p className="text-xs text-[var(--text-muted)]">Active Courses</p>
                  <p className="text-2xl font-bold text-[var(--text-heading)]">{data.courses.length}</p>
                </div>
              </GlassCard>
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
                      <p className="text-xs text-[var(--text-muted)]">Learning Streak</p>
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

            {/* Active Course Completion & Assessment Scores */}
            <section className="space-y-4">
              <h2 className="text-xl font-bold text-[var(--text-heading)]">My Learning Progress &amp; Test Scores</h2>
              {data.courses.length === 0 ? (
                <GlassCard className="space-y-3 text-sm text-[var(--text-muted)]">
                  <p>You have not enrolled in or completed topics in any course yet.</p>
                  <Link href="/lms">
                    <GlossyButton variant="emerald">Explore Courses</GlossyButton>
                  </Link>
                </GlassCard>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {data.courses.map((c) => (
                    <GlassCard key={c.course_id} className="flex flex-col justify-between space-y-4">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-bold text-[var(--text-heading)]">{c.course_title}</h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                              c.access_tier === "paid"
                                ? "bg-amber-500/15 text-amber-400"
                                : "bg-emerald-500/15 text-emerald-400"
                            }`}
                          >
                            {c.access_tier}
                          </span>
                        </div>
                        <ProgressBar value={Number(c.completion_percentage)} label="Linear Course Progress" />

                        {c.exam_attempts.length > 0 && (
                          <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-xs">
                            <p className="font-bold text-[var(--text-heading)]">Assessment Marks</p>
                            {c.exam_attempts.map((att, idx) => (
                              <div key={idx} className="flex items-center justify-between gap-2 text-[var(--text-muted)]">
                                <span className="truncate">
                                  {att.assessment_title} (#{att.attempt_number}/{att.max_attempts})
                                </span>
                                <span className="inline-flex shrink-0 items-center gap-1 font-semibold">
                                  {att.grading_status === "pending_review" ? (
                                    <span className="text-amber-400">Pending Review</span>
                                  ) : (
                                    <>
                                      {att.passed && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                                      <span className={att.passed ? "text-emerald-400" : "text-orange-400"}>
                                        {att.score_percentage}%
                                      </span>
                                    </>
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2">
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

            {/* Certificates & Bookmarks */}
            <section id="certificates" className="space-y-4">
              <h2 className="text-xl font-bold text-[var(--text-heading)]">Earned Certificates &amp; Study Notes</h2>
              {data.certificates.length === 0 && data.bookmarks.length === 0 ? (
                <GlassCard className="text-sm text-[var(--text-muted)]">
                  Complete paid courses &amp; final assessments to earn verifiable certificates, or bookmark lessons for quick revision.
                </GlassCard>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {data.certificates.map((cert) => (
                    <Link key={cert.certificate_code} href={`/lms/verify/${cert.certificate_code}`}>
                      <GlassCard className="flex items-center justify-between border-emerald-500/40 transition hover:border-emerald-400">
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
          <GlassCard className="text-sm text-[var(--text-muted)]">Loading learner dashboard...</GlassCard>
        ) : null}
      </main>
    </div>
  );
}
