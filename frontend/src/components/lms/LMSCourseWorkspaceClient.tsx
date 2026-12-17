"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Award,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Heart,
  Lock,
  Play,
  ShoppingBag,
} from "lucide-react";
import { AssessmentRunnerPanel } from "@/components/lms/AssessmentRunnerPanel";
import { LMSHeader } from "@/components/lms/LMSHeader";
import { PythonPlayground } from "@/components/lms/PythonPlayground";
import { GlassCard, GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";
import { RichMediaRenderer } from "@/components/ui/RichMediaRenderer";
import { apiRequest } from "@/lib/clientApi";
import type { CoursePricing, CourseSummary, LMSSiteSettings, PositionedImageDTO } from "@/lib/types";
import { setAuthModalOpen, setCounts, useAppDispatch, useAppSelector } from "@/store/store";

export interface AssessmentOutlineDTO {
  id: number;
  module: number | null;
  lesson: number | null;
  title: string;
  assessment_type: "practice_quiz" | "module_exam" | "final_exam";
  access_level: "free" | "paid";
  total_marks: string;
  pass_percentage: string;
  max_attempts: number;
}

export interface ExerciseDTO {
  id: number;
  module?: number | null;
  title: string;
  prompt: string;
  exercise_type?: string;
  code_template: string;
  access_level?: "free" | "paid";
}

export interface CourseOutlinePayload {
  id: number;
  title: string;
  slug: string;
  short_description: string;
  overview: string;
  course_type: "free" | "paid" | "hybrid";
  pricing: CoursePricing;
  is_wishlisted: boolean;
  is_in_cart: boolean;
  has_paid_access: boolean;
  is_gated: boolean;
  auth_gate_heading?: string;
  auth_gate_message?: string;
  completed_lesson_ids?: number[];
  solved_exercise_ids?: number[];
  certificate_code?: string | null;
  assessment_summaries?: Record<
    string,
    {
      attempts_used: number;
      latest_score_percentage: string;
      latest_passed: boolean;
      latest_grading_status: string;
    }
  >;
  assessments?: AssessmentOutlineDTO[];
  module_exercises?: ExerciseDTO[];
  modules: Array<{
    id: number;
    title: string;
    access_level: "free" | "paid";
    lessons: Array<{
      id: number;
      title: string;
      slug: string;
      effective_access: "free" | "paid";
      estimated_minutes: number;
    }>;
  }>;
}

interface LessonDetailPayload {
  id: number;
  module?: number;
  title: string;
  text_content: string;
  youtube_video_url: string;
  attachment_file?: string | null;
  positioned_images: PositionedImageDTO[];
  code_examples: Array<{
    id: number;
    title: string;
    description: string;
    starter_code: string;
    is_runnable?: boolean;
    insert_after_paragraph?: number;
  }>;
  exercises: ExerciseDTO[];
  is_completed?: boolean;
  is_bookmarked?: boolean;
  personal_note?: string;
  video_watched_seconds?: number;
  locked?: boolean;
}

function toYouTubeEmbedUrl(url: string, startSeconds = 0): string | null {
  if (!url) return null;
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
  if (!match) return null;
  const startParam = startSeconds > 0 ? `?start=${Math.floor(startSeconds)}` : "";
  return `https://www.youtube-nocookie.com/embed/${match[1]}${startParam}`;
}

export function LMSCourseWorkspaceClient({
  siteSettings,
  courses = [],
  initialCourse,
  initialLessonId = null,
}: {
  siteSettings: LMSSiteSettings | null;
  courses?: CourseSummary[];
  initialCourse: CourseOutlinePayload | null;
  initialLessonId?: number | null;
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const lmsUser = user && (user.has_lms_access ?? true) ? user : null;
  const userId = lmsUser?.id ?? null;

  const [course, setCourse] = useState<CourseOutlinePayload | null>(initialCourse);
  const allLessons = useMemo(
    () => (course ? course.modules.flatMap((m) => m.lessons) : []),
    [course]
  );

  const defaultLessonId = useMemo(() => {
    if (initialLessonId && allLessons.some((l) => l.id === initialLessonId)) return initialLessonId;
    const firstFree = allLessons.find((l) => l.effective_access === "free");
    return firstFree?.id ?? allLessons[0]?.id ?? null;
  }, [initialLessonId, allLessons]);

  const [activeLessonId, setActiveLessonId] = useState<number | null>(defaultLessonId);
  const [activeAssessmentId, setActiveAssessmentId] = useState<number | null>(null);
  const [lessonData, setLessonData] = useState<LessonDetailPayload | null>(null);
  const [lockedLessonPricing, setLockedLessonPricing] = useState<CoursePricing | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<number>>(
    () => new Set(initialCourse?.completed_lesson_ids || [])
  );
  const [solvedExerciseIds, setSolvedExerciseIds] = useState<Set<number>>(
    () => new Set(initialCourse?.solved_exercise_ids || [])
  );
  const [playgroundCode, setPlaygroundCode] = useState<string | null>(null);
  const [exerciseAnswers, setExerciseAnswers] = useState<Record<number, string>>({});
  const [exerciseFeedback, setExerciseFeedback] = useState<
    Record<number, { ok: boolean; msg: string; stdout?: string; stderr?: string; plots?: string[] }>
  >({});
  const [noteText, setNoteText] = useState("");
  const [workspaceNotice, setWorkspaceNotice] = useState<{ msg: string; err: boolean } | null>(null);
  const [issuedCertCode, setIssuedCertCode] = useState<string | null>(
    initialCourse?.certificate_code || null
  );
  const [mobileChaptersOpen, setMobileChaptersOpen] = useState(false);

  const watchSecondsRef = useRef(0);

  const showNotice = (msg: string, err = false) => {
    setWorkspaceNotice({ msg, err });
    setTimeout(() => setWorkspaceNotice(null), 4000);
  };

  const loadLesson = async (lessonId: number) => {
    setActiveAssessmentId(null);
    setActiveLessonId(lessonId);
    setLockedLessonPricing(null);
    const res = await apiRequest<LessonDetailPayload & { pricing?: CoursePricing; detail?: string }>(
      `/api/v1/lms/lessons/${lessonId}/`
    );
    if (res.ok) {
      setLessonData(res.data);
      setNoteText(res.data.personal_note || "");
      watchSecondsRef.current = res.data.video_watched_seconds || 0;
      if (res.data.is_completed) {
        setCompletedIds((prev) => new Set(prev).add(lessonId));
      }
      for (const ex of res.data.exercises || []) {
        if (ex.code_template && !exerciseAnswers[ex.id]) {
          setExerciseAnswers((prev) => ({ ...prev, [ex.id]: ex.code_template }));
        }
      }
    } else if (res.status === 403 && res.data.locked) {
      setLessonData(null);
      setLockedLessonPricing(res.data.pricing || course?.pricing || null);
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
    } else {
      showNotice(res.data.detail || "Unable to open this lesson.", true);
    }
  };

  const refreshCourseOutline = async () => {
    if (!course) return;
    const res = await apiRequest<CourseOutlinePayload>(`/api/v1/lms/courses/${course.slug}/`);
    if (res.ok) {
      setCourse(res.data);
      if (res.data.completed_lesson_ids) setCompletedIds(new Set(res.data.completed_lesson_ids));
      if (res.data.solved_exercise_ids) setSolvedExerciseIds(new Set(res.data.solved_exercise_ids));
      if (res.data.certificate_code) setIssuedCertCode(res.data.certificate_code);
    }
  };

  useEffect(() => {
    if (!course) return;
    if (userId) {
      void refreshCourseOutline();
    }
    if (activeLessonId) {
      void loadLesson(activeLessonId);
    }
  }, [userId, course?.slug]);

  // Periodically persist watch time while user is viewing a video lesson
  useEffect(() => {
    if (!userId || !lessonData?.id || !lessonData.youtube_video_url) return;
    const lid = lessonData.id;
    const interval = setInterval(() => {
      watchSecondsRef.current += 15;
      void apiRequest(`/api/v1/lms/lessons/${lid}/video-progress/`, {
        method: "POST",
        body: JSON.stringify({ video_watched_seconds: watchSecondsRef.current }),
      });
    }, 15000);
    return () => clearInterval(interval);
  }, [userId, lessonData?.id, lessonData?.youtube_video_url]);

  if (!course) {
    return (
      <main className="w-full px-2 py-12 text-center sm:px-3">
        <GlassCard className="space-y-4">
          <p className="text-lg font-bold text-[var(--text-heading)]">Course not found.</p>
          <Link href="/lms">
            <GlossyButton>Browse All Courses</GlossyButton>
          </Link>
        </GlassCard>
      </main>
    );
  }

  const activeIdx = allLessons.findIndex((l) => l.id === activeLessonId);
  const prevLesson = activeIdx > 0 ? allLessons[activeIdx - 1] : null;
  const nextLesson = activeIdx >= 0 && activeIdx < allLessons.length - 1 ? allLessons[activeIdx + 1] : null;
  const embedUrl = lessonData ? toYouTubeEmbedUrl(lessonData.youtube_video_url, lessonData.video_watched_seconds || 0) : null;

  const handleMarkComplete = async () => {
    if (!lmsUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    if (!activeLessonId) return;
    const res = await apiRequest<{ is_completed: boolean; certificate_code?: string | null; detail?: string }>(
      `/api/v1/lms/lessons/${activeLessonId}/complete/`,
      { method: "POST" }
    );
    if (res.ok) {
      setCompletedIds((prev) => new Set(prev).add(activeLessonId));
      if (res.data.certificate_code) {
        setIssuedCertCode(res.data.certificate_code);
        showNotice(`Course 100% completed! Certificate issued: ${res.data.certificate_code}`);
      } else {
        showNotice("Topic marked completed!");
      }
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
    } else {
      showNotice(res.data.detail || "Unable to mark lesson completed.", true);
    }
  };

  const handleSaveBookmarkNote = async () => {
    if (!lmsUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    if (!activeLessonId || !lessonData) return;
    const res = await apiRequest<{ is_bookmarked: boolean; personal_note: string; detail?: string }>(
      `/api/v1/lms/lessons/${activeLessonId}/bookmark/`,
      { method: "POST", body: JSON.stringify({ personal_note: noteText }) }
    );
    if (res.ok) {
      setLessonData({ ...lessonData, is_bookmarked: true, personal_note: res.data.personal_note });
      showNotice("Study note & bookmark saved.");
    } else {
      showNotice(res.data.detail || "Unable to save note.", true);
    }
  };

  const handleRemoveBookmark = async () => {
    if (!activeLessonId || !lessonData) return;
    const res = await apiRequest<{ is_bookmarked: boolean; detail?: string }>(
      `/api/v1/lms/lessons/${activeLessonId}/bookmark/`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setLessonData({ ...lessonData, is_bookmarked: false, personal_note: "" });
      setNoteText("");
      showNotice("Bookmark removed.");
    } else {
      showNotice(res.data?.detail || "Unable to remove bookmark.", true);
    }
  };

  const handleAddToCart = async () => {
    if (!lmsUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ count: number; detail?: string }>("/api/v1/lms/cart/add/", {
      method: "POST",
      body: JSON.stringify({ course_id: course.id }),
    });
    if (res.ok) {
      dispatch(setCounts({ cartCount: res.data.count }));
      window.location.href = "/lms/cart";
    } else {
      showNotice(res.data.detail || "Unable to add course to Cart.", true);
    }
  };

  const handleToggleWishlist = async () => {
    if (!lmsUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ is_wishlisted: boolean; wishlist_count: number; detail?: string }>(
      "/api/v1/lms/wishlist/toggle/",
      { method: "POST", body: JSON.stringify({ course_id: course.id }) }
    );
    if (res.ok) {
      setCourse({ ...course, is_wishlisted: res.data.is_wishlisted });
      dispatch(setCounts({ wishlistCount: res.data.wishlist_count }));
      showNotice(res.data.is_wishlisted ? "Saved to Wishlist." : "Removed from Wishlist.");
    } else {
      showNotice(res.data.detail || "Unable to update Wishlist.", true);
    }
  };

  const handleExerciseSubmit = async (exerciseId: number) => {
    if (!lmsUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{
      is_solved: boolean;
      hint?: string;
      stdout?: string;
      stderr?: string;
      plots?: string[];
      detail?: string;
    }>(`/api/v1/lms/exercises/${exerciseId}/submit/`, {
      method: "POST",
      body: JSON.stringify({ answer: exerciseAnswers[exerciseId] || "" }),
    });
    if (res.ok) {
      if (res.data.is_solved) {
        setSolvedExerciseIds((prev) => new Set(prev).add(exerciseId));
      }
      setExerciseFeedback({
        ...exerciseFeedback,
        [exerciseId]: {
          ok: res.data.is_solved,
          msg: res.data.is_solved ? "Solved! Answer verified." : `Not quite right. ${res.data.hint || "Try again."}`,
          stdout: res.data.stdout,
          stderr: res.data.stderr,
          plots: res.data.plots,
        },
      });
    } else {
      showNotice(res.data.detail || "Unable to evaluate exercise.", true);
    }
  };

  const selectAssessment = (assmId: number) => {
    if (!lmsUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    setActiveAssessmentId(assmId);
  };

  const sidebarContent = (
    <div className="py-2">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <h2 className="text-[16px] font-bold text-[var(--text-heading)]">{course.title}</h2>
        {lmsUser && (
          <button
            type="button"
            onClick={() => void handleToggleWishlist()}
            aria-label="Wishlist"
            className="rounded p-1 hover:bg-white/10"
          >
            <Heart className={`h-4 w-4 ${course.is_wishlisted ? "fill-pink-500 text-pink-500" : "text-[var(--text-muted)]"}`} />
          </button>
        )}
      </div>
      {course.modules.map((mod) => (
        <div key={mod.id} className="border-b border-[var(--border-subtle)]/60 py-2 last:border-b-0">
          <p className="px-4 py-1.5 text-[13px] font-bold text-[var(--text-heading)]">{mod.title}</p>
          <div>
            {mod.lessons.map((les) => {
              const locked = les.effective_access === "paid" && !course.has_paid_access;
              const isDone = completedIds.has(les.id);
              const active = activeAssessmentId === null && les.id === activeLessonId;
              return (
                <button
                  key={les.id}
                  type="button"
                  onClick={() => {
                    setMobileChaptersOpen(false);
                    void loadLesson(les.id);
                  }}
                  className={`flex w-full items-center justify-between px-4 py-1.5 text-left text-[13.5px] leading-snug transition ${
                    active
                      ? "bg-[#04AA6D] font-semibold text-white"
                      : "text-[var(--text-prose)] hover:bg-[var(--border-subtle)]/40"
                  }`}
                >
                  <span className="truncate pr-2">{les.title}</span>
                  {isDone ? (
                    <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${active ? "text-white" : "text-[#04AA6D]"}`} />
                  ) : locked ? (
                    <Lock className={`h-3.5 w-3.5 shrink-0 ${active ? "text-white" : "text-[var(--accent-indigo)]"}`} />
                  ) : null}
                </button>
              );
            })}
            {(course.assessments || [])
              .filter((a) => a.module === mod.id)
              .map((assm) => {
                const locked = assm.access_level === "paid" && !course.has_paid_access;
                const active = activeAssessmentId === assm.id;
                const summary = course.assessment_summaries?.[String(assm.id)];
                return (
                  <button
                    key={`assm_${assm.id}`}
                    type="button"
                    onClick={() => {
                      setMobileChaptersOpen(false);
                      selectAssessment(assm.id);
                    }}
                    className={`flex w-full items-center justify-between px-4 py-1.5 text-left text-[13.5px] leading-snug transition ${
                      active
                        ? "bg-orange-600 font-semibold text-white"
                        : "text-[var(--accent-orange)] hover:bg-orange-500/15"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate pr-2">
                      <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                      {assm.title}
                    </span>
                    {locked ? (
                      <Lock className={`h-3.5 w-3.5 shrink-0 ${active ? "text-white" : "text-[var(--accent-indigo)]"}`} />
                    ) : summary ? (
                      <span
                        className={`shrink-0 px-1.5 py-0.5 text-[10px] font-semibold ${
                          active ? "bg-black/25 text-white" : "bg-[var(--surface-card)] text-[var(--text-heading)]"
                        }`}
                      >
                        {summary.latest_grading_status === "pending_review"
                          ? "Pending"
                          : summary.latest_passed
                          ? `${summary.latest_score_percentage}%`
                          : `${summary.attempts_used}/${assm.max_attempts}`}
                      </span>
                    ) : null}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
      {(course.assessments || []).filter((a) => a.module === null).length > 0 && (
        <div className="border-t border-[var(--border-subtle)] py-2">
          <p className="px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-orange)]">Final Assessments</p>
          {(course.assessments || [])
            .filter((a) => a.module === null)
            .map((assm) => (
              <button
                key={`assm_final_${assm.id}`}
                type="button"
                onClick={() => {
                  setMobileChaptersOpen(false);
                  selectAssessment(assm.id);
                }}
                className={`flex w-full items-center justify-between px-4 py-2 text-left text-[13.5px] font-semibold ${
                  activeAssessmentId === assm.id
                    ? "bg-orange-600 text-white"
                    : "text-[var(--accent-orange)] hover:bg-orange-500/15"
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                  {assm.title}
                </span>
                {assm.access_level === "paid" && !course.has_paid_access && (
                  <Lock className={`h-3.5 w-3.5 shrink-0 ${activeAssessmentId === assm.id ? "text-white" : "text-[var(--accent-indigo)]"}`} />
                )}
              </button>
            ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen pb-16 lg:pb-0">
      <LMSHeader siteSettings={siteSettings} courses={courses} />

      {workspaceNotice && (
        <div
          className={`fixed bottom-16 right-4 z-50 rounded-[5px] border bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold shadow-2xl lg:bottom-5 ${
            workspaceNotice.err
              ? "border-rose-500/40 text-[var(--accent-rose)]"
              : "border-emerald-500/40 text-[var(--accent-emerald)]"
          }`}
        >
          {workspaceNotice.msg}
        </div>
      )}

      {/* W3Schools-style minimal outer padding, ZERO gap between Left Sidebar and Right Content column, tiny vertical gap & border radius between content divs */}
      <div className="w-full px-2 py-2 sm:px-3">
        <div className="flex flex-col gap-0 lg:flex-row">
          <aside className="hidden w-[225px] shrink-0 rounded-l-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] lg:block xl:w-[240px]">
            <div className="sticky top-[96px] max-h-[calc(100vh-100px)] overflow-y-auto">{sidebarContent}</div>
          </aside>

          <main className="min-w-0 flex-1 space-y-2.5">
            {issuedCertCode && (
              <div
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg lg:rounded-l-[4px] border px-5 py-3.5 sm:px-7"
                style={{ backgroundColor: "var(--w3-mint-bg)", borderColor: "var(--w3-mint-border)" }}
              >
                <div className="flex items-center gap-2 text-sm font-bold text-[var(--accent-emerald)]">
                  <Award className="h-5 w-5" />
                  <span>Course Completed! Certificate Code: {issuedCertCode}</span>
                </div>
                <Link href={`/lms/verify/${issuedCertCode}`}>
                  <GlossyButton variant="emerald" className="min-h-[34px] rounded-[5px] px-3 py-1 text-xs">
                    View &amp; Print Certificate
                  </GlossyButton>
                </Link>
              </div>
            )}

            {activeAssessmentId !== null && lmsUser ? (
              <div className="rounded-lg lg:rounded-l-[4px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:p-7">
                <AssessmentRunnerPanel
                  assessmentId={activeAssessmentId}
                  onAddToCart={handleAddToCart}
                  onSubmitted={() => void refreshCourseOutline()}
                />
              </div>
            ) : lockedLessonPricing ? (
              <div className="space-y-4 rounded-lg lg:rounded-l-[4px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-8 text-center sm:p-12">
                <Lock className="mx-auto h-10 w-10 text-indigo-400" />
                <h2 className="text-xl font-bold text-[var(--text-heading)]">Paid Course Topic Locked</h2>
                <p className="mx-auto max-w-lg text-sm text-[var(--text-muted)]">
                  This section is part of the Paid Tier ({lockedLessonPricing.currency} {lockedLessonPricing.final_fee}).{" "}
                  {lmsUser
                    ? "Add this course to your Cart to apply Promo Codes or redeem your Access Code."
                    : "Sign in with your LMS Learner account to purchase and unlock paid topics, tests, and certificates."}
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  {lmsUser ? (
                    <>
                      <GlossyButton onClick={() => void handleAddToCart()}>
                        <ShoppingBag className="h-4 w-4" /> Add to Cart &amp; Checkout
                      </GlossyButton>
                      <GlossyButton variant="secondary" onClick={() => void handleToggleWishlist()}>
                        <Heart className="h-4 w-4 text-pink-500" /> Save to Wishlist
                      </GlossyButton>
                    </>
                  ) : (
                    <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>
                      Sign In / Register to Unlock
                    </GlossyButton>
                  )}
                </div>
              </div>
            ) : lessonData ? (
              <div className="space-y-2.5">
                {/* Block 1: W3Schools Top Title + Previous / Next Card */}
                <div className="rounded-lg lg:rounded-l-[4px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-5 sm:px-7">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-emerald)]">
                    {course.title}
                  </p>
                  <h1 className="mt-1 text-3xl font-normal tracking-tight text-[var(--text-heading)] sm:text-[38px]">
                    {lessonData.title}
                  </h1>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!prevLesson}
                      onClick={() => prevLesson && void loadLesson(prevLesson.id)}
                      className="inline-flex items-center gap-1 rounded-[5px] bg-[#04AA6D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059862] disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      disabled={!nextLesson}
                      onClick={() => nextLesson && void loadLesson(nextLesson.id)}
                      className="inline-flex items-center gap-1 rounded-[5px] bg-[#04AA6D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059862] disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Block 2: W3Schools-style mint callout box */}
                {!lmsUser && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg lg:rounded-l-[4px] border px-5 py-3.5 text-sm sm:px-7"
                    style={{ backgroundColor: "var(--w3-mint-bg)", borderColor: "var(--w3-mint-border)" }}
                  >
                    <span className="font-medium text-[var(--text-heading)]">
                      Reading Free Lesson (Guest Mode) — Sign in to save progress, solve quizzes &amp; unlock tests.
                    </span>
                    <button
                      type="button"
                      onClick={() => dispatch(setAuthModalOpen(true))}
                      className="rounded-[5px] bg-[#04AA6D] px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-[#059862]"
                    >
                      Sign In / Register
                    </button>
                  </div>
                )}

                {/* Block 3: Main Lesson Content, Video & Learning Examples Card */}
                <div className="space-y-5 rounded-lg lg:rounded-l-[4px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-5 sm:px-7">
                  {embedUrl && (
                    <div className="aspect-video overflow-hidden rounded-lg border border-[var(--border-subtle)]">
                      <iframe
                        src={embedUrl}
                        title={lessonData.title}
                        className="h-full w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    </div>
                  )}

                  <RichMediaRenderer
                    html={lessonData.text_content}
                    images={lessonData.positioned_images}
                    codeExamples={lessonData.code_examples}
                    onTryExample={(code) => setPlaygroundCode(code)}
                    enableMath={siteSettings?.enable_latex_math ?? true}
                  />
                </div>

                {/* Block 4: Exercises & Module Practice Problems */}
                {(lessonData.exercises.length > 0 ||
                  (lmsUser &&
                    (course.module_exercises || []).some(
                      (ex) => !ex.module || !lessonData?.module || ex.module === lessonData.module
                    ))) && (
                  <div className="space-y-2.5">
                    {lessonData.exercises.map((ex) => (
                      <div
                        key={ex.id}
                        className="space-y-3 rounded-lg lg:rounded-l-[4px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:px-7"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-base font-bold text-[var(--text-heading)]">Exercise: {ex.title}</h3>
                          {solvedExerciseIds.has(ex.id) && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                              <CheckCircle2 className="h-3 w-3" /> Solved
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-[var(--text-prose)]">{ex.prompt}</p>
                        {!lmsUser ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border-l-4 border-l-[#04AA6D] bg-[var(--surface-subtle)] px-4 py-3 text-xs">
                            <span className="text-[var(--text-muted)]">
                              Sign in with your LMS account to submit exercises and save your solutions.
                            </span>
                            <button
                              type="button"
                              onClick={() => dispatch(setAuthModalOpen(true))}
                              className="rounded-[5px] bg-[#04AA6D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#059862]"
                            >
                              Sign In
                            </button>
                          </div>
                        ) : ex.code_template || (ex.exercise_type && ex.exercise_type !== "fill_in_blank") ? (
                          <div className="space-y-2.5">
                            <GlossyTextarea
                              rows={4}
                              spellCheck={false}
                              className="rounded-md font-mono text-xs"
                              placeholder="Write your Python fix or code..."
                              value={exerciseAnswers[ex.id] || ""}
                              onChange={(e) => setExerciseAnswers({ ...exerciseAnswers, [ex.id]: e.target.value })}
                            />
                            <button
                              type="button"
                              onClick={() => void handleExerciseSubmit(ex.id)}
                              className="rounded-[5px] bg-[#04AA6D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059862]"
                            >
                              Run &amp; Submit Answer &raquo;
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-end gap-2">
                            <div className="min-w-[200px] flex-1">
                              <GlossyInput
                                placeholder="Type your answer..."
                                value={exerciseAnswers[ex.id] || ""}
                                onChange={(e) => setExerciseAnswers({ ...exerciseAnswers, [ex.id]: e.target.value })}
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleExerciseSubmit(ex.id)}
                              className="rounded-[5px] bg-[#04AA6D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059862]"
                            >
                              Submit Answer &raquo;
                            </button>
                          </div>
                        )}
                        {exerciseFeedback[ex.id] && (
                          <div className="space-y-2">
                            <p className={`text-xs font-semibold ${exerciseFeedback[ex.id].ok ? "text-emerald-400" : "text-orange-400"}`}>
                              {exerciseFeedback[ex.id].msg}
                            </p>
                            {exerciseFeedback[ex.id].stdout && (
                              <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-[#0d1117] p-2.5 font-mono text-xs text-emerald-300">
                                {exerciseFeedback[ex.id].stdout}
                              </pre>
                            )}
                            {exerciseFeedback[ex.id].plots?.map((src, i) => (
                              <img key={i} src={src} alt={`Exercise plot ${i + 1}`} className="max-h-56 rounded bg-white p-1" />
                            ))}
                          </div>
                        )}
                      </div>
                    ))}

                    {lmsUser &&
                      (course.module_exercises || [])
                        .filter((ex) => !ex.module || !lessonData?.module || ex.module === lessonData.module)
                        .map((ex) => (
                          <div
                            key={`mod_ex_${ex.id}`}
                            className="space-y-3 rounded-lg lg:rounded-l-[4px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 sm:px-7"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="text-base font-bold text-[var(--text-heading)]">Practice Problem: {ex.title}</h3>
                              {solvedExerciseIds.has(ex.id) && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                                  <CheckCircle2 className="h-3 w-3" /> Solved
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-[var(--text-prose)]">{ex.prompt}</p>
                            <GlossyTextarea
                              rows={4}
                              spellCheck={false}
                              className="rounded-md font-mono text-xs"
                              placeholder="Write your Python solution or answer..."
                              value={exerciseAnswers[ex.id] ?? ex.code_template ?? ""}
                              onChange={(e) => setExerciseAnswers({ ...exerciseAnswers, [ex.id]: e.target.value })}
                            />
                            <button
                              type="button"
                              onClick={() => void handleExerciseSubmit(ex.id)}
                              className="rounded-[5px] bg-[#04AA6D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059862]"
                            >
                              Run &amp; Submit Practice &raquo;
                            </button>
                            {exerciseFeedback[ex.id] && (
                              <div className="space-y-2">
                                <p className={`text-xs font-semibold ${exerciseFeedback[ex.id].ok ? "text-emerald-400" : "text-orange-400"}`}>
                                  {exerciseFeedback[ex.id].msg}
                                </p>
                                {exerciseFeedback[ex.id].stdout && (
                                  <pre className="overflow-x-auto whitespace-pre-wrap rounded-md bg-[#0d1117] p-2.5 font-mono text-xs text-emerald-300">
                                    {exerciseFeedback[ex.id].stdout}
                                  </pre>
                                )}
                                {exerciseFeedback[ex.id].plots?.map((src, i) => (
                                  <img key={i} src={src} alt={`Practice plot ${i + 1}`} className="max-h-56 rounded bg-white p-1" />
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                  </div>
                )}

                {/* Block 5: Bookmarks & Notes Card */}
                {lmsUser && (
                  <div className="space-y-3 rounded-lg lg:rounded-l-[4px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-4 sm:px-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-heading)]">
                        <Bookmark className="h-4 w-4 text-orange-400" /> Lesson Bookmark &amp; Study Notes
                      </h3>
                      {lessonData.attachment_file && (
                        <a
                          href={lessonData.attachment_file}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-emerald-400 hover:underline"
                        >
                          Download Lesson Notes / Notebook
                        </a>
                      )}
                    </div>
                    <GlossyTextarea
                      rows={2}
                      placeholder="Write personal formula notes or reminders for this topic..."
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                    />
                    <div className="flex flex-wrap gap-2">
                      <GlossyButton
                        variant="secondary"
                        onClick={() => void handleSaveBookmarkNote()}
                        className="min-h-[36px] rounded-[5px] px-3 py-1 text-xs"
                      >
                        Save Bookmark &amp; Note
                      </GlossyButton>
                      {lessonData.is_bookmarked && (
                        <GlossyButton
                          variant="ghost"
                          onClick={() => void handleRemoveBookmark()}
                          className="min-h-[36px] rounded-[5px] px-3 py-1 text-xs text-rose-400"
                        >
                          Remove Bookmark
                        </GlossyButton>
                      )}
                    </div>
                  </div>
                )}

                {/* Block 6: Bottom Previous / Complete / Next Card */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg lg:rounded-l-[4px] border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-4 sm:px-7">
                  <button
                    type="button"
                    disabled={!prevLesson}
                    onClick={() => prevLesson && void loadLesson(prevLesson.id)}
                    className="inline-flex items-center gap-1 rounded-[5px] bg-[#04AA6D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059862] disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Previous</span>
                  </button>

                  {lmsUser && (
                    <button
                      type="button"
                      disabled={completedIds.has(lessonData.id)}
                      onClick={() => void handleMarkComplete()}
                      className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#04AA6D] px-4 py-2 text-sm font-semibold text-[#04AA6D] transition hover:bg-[#04AA6D] hover:text-white disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{completedIds.has(lessonData.id) ? "Completed" : "Mark Topic Completed"}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!nextLesson}
                    onClick={() => nextLesson && void loadLesson(nextLesson.id)}
                    className="inline-flex items-center gap-1 rounded-[5px] bg-[#04AA6D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059862] disabled:cursor-not-allowed disabled:bg-[var(--surface-subtle)] disabled:text-[var(--text-muted)]"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-lg lg:rounded-l-[4px] border border-[var(--border-subtle)] bg-[var(--surface-card)] p-8 text-sm text-[var(--text-muted)]">
                Select a topic from the left navigation pane.
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Dock */}
      <div className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-2 backdrop-blur-xl sm:px-3 lg:hidden">
        <GlossyButton variant="secondary" disabled={!prevLesson} onClick={() => prevLesson && void loadLesson(prevLesson.id)} className="px-3 text-xs">
          Prev
        </GlossyButton>
        <GlossyButton onClick={() => setMobileChaptersOpen(true)} className="px-4 text-xs">
          Chapters
        </GlossyButton>
        <GlossyButton variant="emerald" disabled={!nextLesson} onClick={() => nextLesson && void loadLesson(nextLesson.id)} className="px-3 text-xs">
          Next
        </GlossyButton>
      </div>

      <BottomSheetModal open={mobileChaptersOpen} onClose={() => setMobileChaptersOpen(false)} title="Course Modules">
        {sidebarContent}
      </BottomSheetModal>

      <BottomSheetModal
        open={playgroundCode !== null}
        onClose={() => setPlaygroundCode(null)}
        title="Try It Yourself — Python Scientific Playground"
        maxWidth="max-w-6xl"
      >
        {playgroundCode !== null && <PythonPlayground initialCode={playgroundCode} />}
      </BottomSheetModal>
    </div>
  );
}
