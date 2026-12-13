"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bookmark, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, Heart, Lock, Play, ShoppingBag } from "lucide-react";
import { AssessmentRunnerPanel } from "@/components/lms/AssessmentRunnerPanel";
import { LMSHeader } from "@/components/lms/LMSHeader";
import { PythonPlayground } from "@/components/lms/PythonPlayground";
import { GlassCard, GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";
import { CodeSnippetCard, RichMediaRenderer } from "@/components/ui/RichMediaRenderer";
import { apiRequest } from "@/lib/clientApi";
import type { CoursePricing, LMSSiteSettings, PositionedImageDTO } from "@/lib/types";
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
  assessments?: AssessmentOutlineDTO[];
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
  title: string;
  text_content: string;
  youtube_video_url: string;
  attachment_file?: string | null;
  positioned_images: PositionedImageDTO[];
  code_examples: Array<{ id: number; title: string; description: string; starter_code: string }>;
  exercises: Array<{ id: number; title: string; prompt: string; code_template: string }>;
  is_completed?: boolean;
  is_bookmarked?: boolean;
  personal_note?: string;
  video_watched_seconds?: number;
  locked?: boolean;
}

function toYouTubeEmbedUrl(url: string): string | null {
  if (!url) return null;
  const match = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{6,})/);
  return match ? `https://www.youtube-nocookie.com/embed/${match[1]}` : null;
}

export function LMSCourseWorkspaceClient({
  siteSettings,
  initialCourse,
}: {
  siteSettings: LMSSiteSettings | null;
  initialCourse: CourseOutlinePayload | null;
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);

  const [course, setCourse] = useState<CourseOutlinePayload | null>(initialCourse);
  const allLessons = useMemo(
    () => (course ? course.modules.flatMap((m) => m.lessons) : []),
    [course]
  );

  const [activeLessonId, setActiveLessonId] = useState<number | null>(allLessons[0]?.id ?? null);
  const [activeAssessmentId, setActiveAssessmentId] = useState<number | null>(null);
  const [lessonData, setLessonData] = useState<LessonDetailPayload | null>(null);
  const [lockedLessonPricing, setLockedLessonPricing] = useState<CoursePricing | null>(null);
  const [completedIds, setCompletedIds] = useState<Set<number>>(new Set());
  const [playgroundCode, setPlaygroundCode] = useState<string | null>(null);
  const [exerciseAnswers, setExerciseAnswers] = useState<Record<number, string>>({});
  const [exerciseFeedback, setExerciseFeedback] = useState<Record<number, string>>({});
  const [noteText, setNoteText] = useState("");
  const [bookmarkMsg, setBookmarkMsg] = useState("");
  const [mobileChaptersOpen, setMobileChaptersOpen] = useState(false);

  const loadLesson = async (lessonId: number) => {
    setActiveAssessmentId(null);
    setActiveLessonId(lessonId);
    setLockedLessonPricing(null);
    setBookmarkMsg("");
    if (!user) return;
    const res = await apiRequest<LessonDetailPayload & { pricing?: CoursePricing }>(
      `/api/v1/lms/lessons/${lessonId}/`
    );
    if (res.ok) {
      setLessonData(res.data);
      setNoteText(res.data.personal_note || "");
      if (res.data.is_completed) {
        setCompletedIds((prev) => new Set(prev).add(lessonId));
      }
    } else if (res.status === 403 && res.data.locked) {
      setLessonData(null);
      setLockedLessonPricing(res.data.pricing || course?.pricing || null);
    }
  };

  useEffect(() => {
    if (user && course) {
      void apiRequest<CourseOutlinePayload>(`/api/v1/lms/courses/${course.slug}/`).then((res) => {
        if (res.ok) setCourse(res.data);
      });
      if (activeLessonId) {
        void loadLesson(activeLessonId);
      }
    }
  }, [user]);

  if (!course) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <GlassCard>Course not found.</GlassCard>
      </main>
    );
  }

  const activeIdx = allLessons.findIndex((l) => l.id === activeLessonId);
  const prevLesson = activeIdx > 0 ? allLessons[activeIdx - 1] : null;
  const nextLesson = activeIdx >= 0 && activeIdx < allLessons.length - 1 ? allLessons[activeIdx + 1] : null;
  const embedUrl = lessonData ? toYouTubeEmbedUrl(lessonData.youtube_video_url) : null;

  const handleMarkComplete = async () => {
    if (!activeLessonId) return;
    const res = await apiRequest<{ is_completed: boolean; certificate_code?: string | null }>(
      `/api/v1/lms/lessons/${activeLessonId}/complete/`,
      { method: "POST" }
    );
    if (res.ok) {
      setCompletedIds((prev) => new Set(prev).add(activeLessonId));
    }
  };

  const handleSaveBookmarkNote = async () => {
    if (!activeLessonId || !lessonData) return;
    const res = await apiRequest<{ is_bookmarked: boolean; personal_note: string }>(
      `/api/v1/lms/lessons/${activeLessonId}/bookmark/`,
      { method: "POST", body: JSON.stringify({ personal_note: noteText }) }
    );
    if (res.ok) {
      setLessonData({ ...lessonData, is_bookmarked: true, personal_note: res.data.personal_note });
      setBookmarkMsg("Study note & bookmark saved.");
    }
  };

  const handleRemoveBookmark = async () => {
    if (!activeLessonId || !lessonData) return;
    const res = await apiRequest<{ is_bookmarked: boolean }>(
      `/api/v1/lms/lessons/${activeLessonId}/bookmark/`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setLessonData({ ...lessonData, is_bookmarked: false, personal_note: "" });
      setNoteText("");
      setBookmarkMsg("Bookmark removed.");
    }
  };

  const handleAddToCart = async () => {
    if (!user) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ count: number }>("/api/v1/lms/cart/add/", {
      method: "POST",
      body: JSON.stringify({ course_id: course.id }),
    });
    if (res.ok) {
      dispatch(setCounts({ cartCount: res.data.count }));
      window.location.href = "/lms/cart";
    }
  };

  const handleToggleWishlist = async () => {
    if (!user) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ is_wishlisted: boolean; wishlist_count: number }>(
      "/api/v1/lms/wishlist/toggle/",
      { method: "POST", body: JSON.stringify({ course_id: course.id }) }
    );
    if (res.ok) {
      setCourse({ ...course, is_wishlisted: res.data.is_wishlisted });
      dispatch(setCounts({ wishlistCount: res.data.wishlist_count }));
    }
  };

  const handleExerciseSubmit = async (exerciseId: number) => {
    const res = await apiRequest<{ is_solved: boolean; hint: string }>(
      `/api/v1/lms/exercises/${exerciseId}/submit/`,
      { method: "POST", body: JSON.stringify({ answer: exerciseAnswers[exerciseId] || "" }) }
    );
    if (res.ok) {
      setExerciseFeedback({
        ...exerciseFeedback,
        [exerciseId]: res.data.is_solved
          ? "Correct! XP awarded."
          : `Not quite right. ${res.data.hint || "Try again."}`,
      });
    }
  };

  const sidebarContent = (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
        <h2 className="text-sm font-extrabold text-[var(--text-heading)]">{course.title}</h2>
        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-label="Wishlist"
          className="rounded-lg p-1.5 hover:bg-white/10"
        >
          <Heart className={`h-4 w-4 ${course.is_wishlisted ? "fill-pink-500 text-pink-500" : "text-[var(--text-muted)]"}`} />
        </button>
      </div>
      {course.modules.map((mod) => (
        <div key={mod.id} className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">{mod.title}</p>
          <div className="space-y-1">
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
                  className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                    active
                      ? "bg-emerald-600 text-white"
                      : "text-[var(--text-prose)] hover:bg-white/10"
                  }`}
                >
                  <span className="truncate pr-2">{les.title}</span>
                  {isDone ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  ) : locked ? (
                    <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  ) : (
                    <span className="text-[10px] opacity-75">Free</span>
                  )}
                </button>
              );
            })}
            {(course.assessments || [])
              .filter((a) => a.module === mod.id)
              .map((assm) => {
                const locked = assm.access_level === "paid" && !course.has_paid_access;
                const active = activeAssessmentId === assm.id;
                return (
                  <button
                    key={`assm_${assm.id}`}
                    type="button"
                    onClick={() => {
                      setMobileChaptersOpen(false);
                      setActiveAssessmentId(assm.id);
                    }}
                    className={`flex min-h-[38px] w-full items-center justify-between rounded-xl px-3 py-1.5 text-left text-xs font-medium transition ${
                      active
                        ? "bg-orange-500 text-white"
                        : "text-orange-300 hover:bg-orange-500/15"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 truncate pr-2">
                      <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                      {assm.title}
                    </span>
                    {locked && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                  </button>
                );
              })}
          </div>
        </div>
      ))}
      {(course.assessments || []).filter((a) => a.module === null).length > 0 && (
        <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-3">
          <p className="text-xs font-bold uppercase tracking-wider text-orange-400">Final Assessments</p>
          {(course.assessments || [])
            .filter((a) => a.module === null)
            .map((assm) => (
              <button
                key={`assm_final_${assm.id}`}
                type="button"
                onClick={() => {
                  setMobileChaptersOpen(false);
                  setActiveAssessmentId(assm.id);
                }}
                className={`flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold ${
                  activeAssessmentId === assm.id
                    ? "bg-orange-500 text-white"
                    : "text-orange-300 hover:bg-orange-500/15"
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                  {assm.title}
                </span>
                {assm.access_level === "paid" && !course.has_paid_access && (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
              </button>
            ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen pb-20 lg:pb-8">
      <LMSHeader siteSettings={siteSettings} />

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-12 lg:px-6">
        <aside className="hidden lg:col-span-3 lg:block">
          <GlassCard className="sticky top-28 max-h-[78vh] overflow-y-auto p-4">{sidebarContent}</GlassCard>
        </aside>

        <main className="space-y-6 lg:col-span-9">
          {!user ? (
            <GlassCard className="space-y-4">
              <h1 className="text-2xl font-extrabold text-[var(--text-heading)]">{course.title}</h1>
              <p className="text-sm text-[var(--text-muted)]">{course.short_description}</p>
              <div className="rounded-2xl border border-orange-500/30 bg-orange-500/10 p-6 text-center space-y-3">
                <Lock className="mx-auto h-8 w-8 text-orange-400" />
                <h2 className="text-lg font-bold text-[var(--text-heading)]">
                  {course.auth_gate_heading || "Sign in to access lessons, playground & quizzes"}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">{course.auth_gate_message}</p>
                <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>
                  Sign In / Register with Email
                </GlossyButton>
              </div>
            </GlassCard>
          ) : activeAssessmentId !== null ? (
            <AssessmentRunnerPanel assessmentId={activeAssessmentId} onAddToCart={handleAddToCart} />
          ) : lockedLessonPricing ? (
            <GlassCard className="space-y-4 border-amber-500/40 text-center">
              <Lock className="mx-auto h-10 w-10 text-amber-400" />
              <h2 className="text-xl font-bold text-[var(--text-heading)]">Paid Course Topic Locked</h2>
              <p className="text-sm text-[var(--text-muted)]">
                Course Fee: <strong>{lockedLessonPricing.currency} {lockedLessonPricing.final_fee}</strong>. Add to Cart to apply Promo Codes and redeem your Access Code.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <GlossyButton onClick={handleAddToCart}>
                  <ShoppingBag className="h-4 w-4" /> Add to Cart & Checkout
                </GlossyButton>
                <GlossyButton variant="secondary" onClick={handleToggleWishlist}>
                  <Heart className="h-4 w-4 text-pink-500" /> Save to Wishlist
                </GlossyButton>
              </div>
            </GlassCard>
          ) : lessonData ? (
            <GlassCard className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-4">
                <GlossyButton
                  variant="secondary"
                  disabled={!prevLesson}
                  onClick={() => prevLesson && void loadLesson(prevLesson.id)}
                  className="px-3 py-1.5 text-xs"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous
                </GlossyButton>
                <h1 className="text-xl font-extrabold text-[var(--text-heading)] sm:text-2xl">{lessonData.title}</h1>
                <GlossyButton
                  variant="emerald"
                  disabled={!nextLesson}
                  onClick={() => nextLesson && void loadLesson(nextLesson.id)}
                  className="px-3 py-1.5 text-xs"
                >
                  Next <ChevronRight className="h-4 w-4" />
                </GlossyButton>
              </div>

              {embedUrl && (
                <div className="aspect-video overflow-hidden rounded-2xl border border-[var(--border-subtle)]">
                  <iframe
                    src={embedUrl}
                    title={lessonData.title}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}

              <RichMediaRenderer html={lessonData.text_content} images={lessonData.positioned_images} />

              {lessonData.code_examples.map((ex) => (
                <div key={ex.id} className="space-y-2">
                  <CodeSnippetCard title={ex.title} code={ex.starter_code} />
                  <GlossyButton variant="emerald" onClick={() => setPlaygroundCode(ex.starter_code)}>
                    <Play className="h-4 w-4" /> Try it Yourself in Python Playground
                  </GlossyButton>
                </div>
              ))}

              {lessonData.exercises.map((ex) => (
                <GlassCard key={ex.id} className="space-y-3 bg-[var(--surface-subtle)]">
                  <h3 className="font-bold text-[var(--text-heading)]">Exercise: {ex.title}</h3>
                  <p className="text-sm text-[var(--text-prose)]">{ex.prompt}</p>
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="flex-1 min-w-[200px]">
                      <GlossyInput
                        placeholder="Type your answer..."
                        value={exerciseAnswers[ex.id] || ""}
                        onChange={(e) => setExerciseAnswers({ ...exerciseAnswers, [ex.id]: e.target.value })}
                      />
                    </div>
                    <GlossyButton variant="emerald" onClick={() => handleExerciseSubmit(ex.id)}>
                      Submit Answer
                    </GlossyButton>
                  </div>
                  {exerciseFeedback[ex.id] && (
                    <p className="text-xs font-semibold text-orange-400">{exerciseFeedback[ex.id]}</p>
                  )}
                </GlassCard>
              ))}

              <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-heading)]">
                    <Bookmark className="h-4 w-4 text-orange-400" /> Lesson Bookmark & Study Notes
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2">
                    <GlossyButton variant="secondary" onClick={handleSaveBookmarkNote} className="min-h-[38px] px-3 py-1.5 text-xs">
                      Save Bookmark & Note
                    </GlossyButton>
                    {lessonData.is_bookmarked && (
                      <GlossyButton variant="ghost" onClick={handleRemoveBookmark} className="min-h-[38px] px-3 py-1.5 text-xs text-rose-400">
                        Remove Bookmark
                      </GlossyButton>
                    )}
                  </div>
                  {bookmarkMsg && <span className="text-xs text-emerald-400">{bookmarkMsg}</span>}
                </div>
              </div>

              <div className="flex justify-end border-t border-[var(--border-subtle)] pt-4">
                <GlossyButton variant="emerald" onClick={handleMarkComplete}>
                  <CheckCircle2 className="h-4 w-4" /> {completedIds.has(lessonData.id) ? "Completed" : "Mark Topic Completed"}
                </GlossyButton>
              </div>
            </GlassCard>
          ) : (
            <GlassCard className="text-sm text-[var(--text-muted)]">Select a topic from the left navigation pane.</GlassCard>
          )}
        </main>
      </div>

      {/* Mobile Bottom Dock */}
      <div className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2 backdrop-blur-xl lg:hidden">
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
        maxWidth="max-w-5xl"
      >
        {playgroundCode !== null && <PythonPlayground initialCode={playgroundCode} />}
      </BottomSheetModal>
    </div>
  );
}
