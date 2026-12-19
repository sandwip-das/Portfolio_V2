"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  CheckCircle2,
  Code2,
  Cpu,
  GraduationCap,
  Heart,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Terminal,
} from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { LearnerReviewsGrid } from "@/components/ui/LearnerReviewsGrid";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";
import { LMSHeader } from "@/components/lms/LMSHeader";
import { resolveLMSTitle } from "@/lib/branding";
import { apiRequest, formatApiError } from "@/lib/clientApi";
import type { CourseSummary, LMSSiteSettings, ReviewItem } from "@/lib/types";
import { setAuthModalOpen, setCounts, useAppDispatch, useAppSelector } from "@/store/store";

export function LMSCatalogClient({
  siteSettings,
  categories,
  initialCourses,
  initialReviews = [],
  initialQuery = "",
  initialType = "all",
  initialCategory = "",
}: {
  siteSettings: LMSSiteSettings | null;
  categories: Array<{ id: number; name: string; slug: string; icon_class: string }>;
  initialCourses: CourseSummary[];
  initialReviews?: ReviewItem[];
  initialQuery?: string;
  initialType?: "all" | "free" | "hybrid" | "paid";
  initialCategory?: string;
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const lmsUser = user && (user.has_lms_access ?? true) ? user : null;
  const userId = lmsUser?.id ?? null;
  const prevUserIdRef = useRef<number | null>(userId);

  const [courses, setCourses] = useState<CourseSummary[]>(initialCourses);
  const [reviews, setReviews] = useState<ReviewItem[]>(initialReviews);
  const [query, setQuery] = useState(initialQuery);
  const [typeFilter, setTypeFilter] = useState<"all" | "free" | "hybrid" | "paid">(
    initialType === "paid" ? "all" : initialType
  );
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewForm, setReviewForm] = useState({
    reviewer_name: "",
    reviewer_email: "",
    profession: "",
    location: "",
    rating: 5,
    comment: "",
  });
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setTypeFilter(initialType === "paid" ? "all" : initialType);
  }, [initialType]);

  useEffect(() => {
    setCategorySlug(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    if (lmsUser) {
      setReviewForm((prev) => ({
        ...prev,
        reviewer_name:
          prev.reviewer_name || `${lmsUser.first_name || ""} ${lmsUser.last_name || ""}`.trim() || lmsUser.username,
        reviewer_email: prev.reviewer_email || lmsUser.email || "",
        profession: prev.profession || lmsUser.profile?.profession || "",
        location: prev.location || lmsUser.profile?.location || "",
      }));
    }
  }, [lmsUser]);

  useEffect(() => {
    if (prevUserIdRef.current !== userId || userId) {
      prevUserIdRef.current = userId;
      void apiRequest<CourseSummary[] | { results?: CourseSummary[] }>("/api/v1/lms/courses/").then((res) => {
        if (res.ok) {
          const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
          if (list.length > 0) setCourses(list);
        }
      });
    }
  }, [userId]);

  useEffect(() => {
    if (initialReviews.length > 0) return;
    void apiRequest<{ reviews?: ReviewItem[] }>("/api/v1/core/bootstrap/").then((res) => {
      if (res.ok && res.data.reviews) {
        setReviews(res.data.reviews);
      }
    });
  }, [initialReviews.length]);

  const showToast = (msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 3500);
  };

  const handleToggleWishlist = async (course: CourseSummary) => {
    if (!lmsUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ is_wishlisted: boolean; wishlist_count: number; detail?: string }>(
      "/api/v1/lms/wishlist/toggle/",
      { method: "POST", body: JSON.stringify({ course_id: course.id }) }
    );
    if (res.ok) {
      setCourses((prev) =>
        prev.map((c) => (c.id === course.id ? { ...c, is_wishlisted: res.data.is_wishlisted } : c))
      );
      dispatch(setCounts({ wishlistCount: res.data.wishlist_count }));
      showToast(res.data.is_wishlisted ? "Added to Wishlist." : "Removed from Wishlist.");
    } else if (res.status === 401 || res.status === 403) {
      dispatch(setAuthModalOpen(true));
    } else {
      showToast(res.data.detail || "Unable to update Wishlist.", true);
    }
  };

  const handleAddToCart = async (course: CourseSummary) => {
    if (!lmsUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    if (course.is_in_cart) {
      router.push("/lms/cart");
      return;
    }
    const res = await apiRequest<{ count: number; detail?: string }>("/api/v1/lms/cart/add/", {
      method: "POST",
      body: JSON.stringify({ course_id: course.id }),
    });
    if (res.ok) {
      setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, is_in_cart: true } : c)));
      dispatch(setCounts({ cartCount: res.data.count }));
      showToast("Added to Cart. Apply promo codes inside Cart!");
    } else if (res.status === 401 || res.status === 403) {
      dispatch(setAuthModalOpen(true));
    } else {
      showToast(res.data.detail || "Unable to add course to Cart.", true);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    const res = await apiRequest<{ detail?: string }>("/api/v1/core/reviews/", {
      method: "POST",
      body: JSON.stringify(reviewForm),
    });
    setSubmittingReview(false);
    if (res.ok) {
      setReviewOpen(false);
      setReviewForm((prev) => ({ ...prev, comment: "" }));
      showToast(res.data.detail || "Review submitted for verification! Thank you for sharing.");
    } else {
      showToast(formatApiError(res.data, "Unable to submit review right now."), true);
    }
  };

  const resetFilters = () => {
    setQuery("");
    setTypeFilter("all");
    setCategorySlug("");
  };

  // Never render paid-only course cards on the LMS landing page;
  // Paid-tier courses are showcased inside the navbar "Paid Courses" dropdown.
  const landingCourses = useMemo(
    () => courses.filter((c) => c.course_type !== "paid"),
    [courses]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return landingCourses.filter((c) => {
      const qMatch =
        !needle ||
        c.title.toLowerCase().includes(needle) ||
        c.short_nav_label.toLowerCase().includes(needle) ||
        c.short_description.toLowerCase().includes(needle) ||
        (c.category?.name || "").toLowerCase().includes(needle);
      const typeMatch = typeFilter === "all" || c.course_type === typeFilter;
      const catMatch = !categorySlug || c.category?.slug === categorySlug;
      return qMatch && typeMatch && catMatch;
    });
  }, [landingCourses, query, typeFilter, categorySlug]);

  const academyTitle = resolveLMSTitle(siteSettings?.academy_name);
  const wishlistEnabled = (siteSettings?.enable_wishlist ?? true) && Boolean(lmsUser);
  const cartEnabled = (siteSettings?.enable_cart_and_promo ?? true) && Boolean(lmsUser);
  const freeCount = landingCourses.length;
  const certCount = courses.filter((c) => c.has_certificate).length;

  const heroHeadline =
    siteSettings?.hero_heading || "Master Python, Data Science & Computational Physics";
  const heroWords = heroHeadline.split(" ");
  const heroSplitIdx = Math.max(1, Math.floor(heroWords.length / 2));
  const heroLead = heroWords.slice(0, heroSplitIdx).join(" ");
  const heroHighlight = heroWords.slice(heroSplitIdx).join(" ");

  return (
    <div className="lms-shell min-h-screen">
      <LMSHeader
        siteSettings={siteSettings}
        courses={courses}
        searchValue={query}
        onSearchChange={setQuery}
        onResetFilters={resetFilters}
      />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 border bg-[var(--surface-card)] px-4 py-3 text-xs font-semibold shadow-2xl ${
            toast.err
              ? "border-[var(--lms-crimson)]/50 text-[var(--lms-crimson)]"
              : "border-[var(--lms-primary)]/50 text-[var(--lms-primary)]"
          }`}
        >
          {toast.msg}
        </div>
      )}

      <main className="w-full px-0">
        {/* Section 1: Centered LWS-Style Hero + Framed Showcase + 4-Column Stats Bar */}
        <section className="lws-hero-grid border-b border-[var(--border-subtle)] px-0 py-12 sm:py-16">
          <div className="mx-auto w-full max-w-[1280px] space-y-10 px-4 sm:px-6">
            <div className="mx-auto max-w-4xl space-y-6 text-center">
              <div className="flex items-center justify-center gap-3 font-mono text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--text-muted)]">
                <span className="h-px w-8 bg-[var(--lms-crimson)] sm:w-12" />
                <span>Python • AI &amp; Agentic Systems • Computational Physics • Aviation Research</span>
                <span className="h-px w-8 bg-[var(--lms-crimson)] sm:w-12" />
              </div>

              <h1 className="text-4xl font-extrabold uppercase leading-[1.08] tracking-tight text-[var(--text-heading)] sm:text-5xl lg:text-6xl">
                <span className="text-[var(--lms-crimson)]">{heroLead}</span>{" "}
                <span>{heroHighlight}</span>
              </h1>

              <p className="mx-auto max-w-2xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-lg">
                {siteSettings?.hero_subtitle ||
                  "Structured courses across Python, Machine Learning, Deep & Agentic AI, Semiconductor & Modern Physics, Nanotechnology, Computational Physics, and Aviation Ground Operations Research."}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
                <a
                  href="#catalog"
                  className="lws-btn-chamfer inline-flex items-center gap-2 px-7 py-3.5 font-mono text-xs font-bold uppercase tracking-wider sm:text-sm"
                >
                  <span>Explore Courses</span>
                  <ArrowRight className="h-4 w-4" />
                </a>

                {lmsUser ? (
                  <Link
                    href="/lms/my-progress"
                    className="inline-flex items-center gap-2.5 border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-heading)] transition hover:border-[var(--lms-primary)] hover:text-[var(--lms-primary)]"
                  >
                    <BookOpenCheck className="h-4 w-4 text-[var(--lms-primary)]" />
                    <span>My Progress &amp; Certificates</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => dispatch(setAuthModalOpen(true))}
                    className="inline-flex items-center gap-2.5 border border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text-heading)] transition hover:border-[var(--lms-primary)] hover:text-[var(--lms-primary)]"
                  >
                    <BookOpenCheck className="h-4 w-4 text-[var(--lms-sky)]" />
                    <span>Sign In for Quizzes &amp; Tracking</span>
                  </button>
                )}
              </div>
            </div>

            {/* Centered Framed Curriculum & Research Module Preview */}
            <div className="relative mx-auto max-w-5xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl">
              <span className="pointer-events-none absolute -left-1 -top-1 h-4 w-4 border-l-2 border-t-2 border-[var(--lms-primary)]" />
              <span className="pointer-events-none absolute -right-1 -top-1 h-4 w-4 border-r-2 border-t-2 border-[var(--lms-primary)]" />
              <span className="pointer-events-none absolute -bottom-1 -left-1 h-4 w-4 border-b-2 border-l-2 border-[var(--lms-crimson)]" />
              <span className="pointer-events-none absolute -bottom-1 -right-1 h-4 w-4 border-b-2 border-r-2 border-[var(--lms-crimson)]" />

              <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-12 lg:items-center">
                <div className="space-y-4 lg:col-span-6">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                    <span className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-wider text-[var(--lms-primary)]">
                      <Terminal className="h-4 w-4" />
                      <span>{landingCourses[0]?.category?.name || "Applied Research Track"}</span>
                    </span>
                    <span className="border border-[var(--lms-primary)]/40 bg-[var(--lms-primary)]/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--lms-primary)]">
                      {landingCourses.length > 0 ? "Free Lessons Open" : "Curriculum Ready"}
                    </span>
                  </div>

                  {landingCourses[0] ? (
                    <div className="space-y-3">
                      <h2 className="text-xl font-extrabold text-[var(--text-heading)] sm:text-2xl">
                        {landingCourses[0].title}
                      </h2>
                      <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                        {landingCourses[0].short_description}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <Link
                          href={`/lms/courses/${landingCourses[0].slug}`}
                          className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[var(--lms-primary)] hover:underline"
                        >
                          <span>Open Course Syllabus</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-[var(--text-muted)]">
                      Structured modules covering Python, AI, Semiconductor &amp; Modern Physics, and Aviation Ground Operations Research appear here once published.
                    </p>
                  )}
                </div>

                {/* Research Module Code Preview Panel (No Direct Standalone Playground Link) */}
                <div className="border border-[var(--border-subtle)] bg-[var(--input-bg)] p-4 font-mono text-xs lg:col-span-6">
                  <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2 text-[11px] text-[var(--text-muted)]">
                    <span>bandgap_and_operations.py</span>
                    <span className="text-[var(--lms-sky)]">In-Lesson Module</span>
                  </div>
                  <pre className="overflow-x-auto leading-relaxed text-[var(--text-prose)]">
                    <code>{`# Semiconductor Band-Gap Calculation (300K)
temp_k = 300.0
intrinsic_gap = 1.12 - (4.73e-4 * temp_k**2) / (temp_k + 636)
print(f"Silicon Eg at 300K: {intrinsic_gap:.4f} eV")`}</code>
                  </pre>
                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-[11px]">
                    <span className="text-[var(--lms-primary)]">Practice interactive modules inside courses after sign-in</span>
                    <a href="#catalog" className="font-bold text-[var(--text-heading)] hover:text-[var(--lms-primary)]">
                      Explore →
                    </a>
                  </div>
                </div>
              </div>

              {/* Anchored 4-Column Architectural Stats Bar */}
              <div className="grid grid-cols-2 divide-y border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] sm:grid-cols-4 sm:divide-x sm:divide-y-0 divide-[var(--border-subtle)]">
                <div className="p-4 text-center">
                  <p className="font-mono text-2xl font-extrabold text-[var(--lms-primary)]">{freeCount}</p>
                  <p className="mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    Open Courses
                  </p>
                </div>
                <div className="p-4 text-center">
                  <p className="font-mono text-2xl font-extrabold text-[var(--lms-sky)]">{certCount}</p>
                  <p className="mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    Certifications
                  </p>
                </div>
                <div className="p-4 text-center">
                  <p className="font-mono text-2xl font-extrabold text-[var(--lms-crimson)]">AI &amp; Physics</p>
                  <p className="mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    Core Focus
                  </p>
                </div>
                <div className="p-4 text-center">
                  <p className="font-mono text-2xl font-extrabold text-[var(--text-heading)]">Free Read</p>
                  <p className="mt-0.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[var(--text-muted)]">
                    Open Curriculum
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Open Curriculum & Course Grid (LWS-Style Cards, Paid-only excluded from grid) */}
        <section id="catalog" className="mx-auto w-full max-w-[1280px] space-y-6 px-4 py-12 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs font-bold uppercase tracking-widest text-[var(--lms-crimson)]">
                — OPEN_CURRICULUM_
              </p>
              <h2 className="mt-1 text-2xl font-extrabold text-[var(--text-heading)] sm:text-3xl">
                Interactive Courses &amp; Learning Tracks
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)] sm:text-sm">
                Read free lessons immediately without login. Paid-only courses &amp; upgrades live in the{" "}
                <strong className="text-[var(--lms-crimson)]">Paid Courses</strong> dropdown above.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5 font-mono text-xs font-semibold">
              {(["all", "free", "hybrid"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTypeFilter(tab)}
                  className={`min-h-[38px] border px-3.5 uppercase tracking-wider transition ${
                    typeFilter === tab
                      ? "border-[var(--lms-primary)] bg-[var(--lms-primary)] text-[var(--lms-primary-fg)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:border-[var(--lms-primary)] hover:text-[var(--text-heading)]"
                  }`}
                >
                  {tab === "hybrid" ? "Free + Paid Tier" : tab === "free" ? "100% Free" : "All Open"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <GlossyInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={siteSettings?.search_placeholder || "Search Python, NumPy, Pandas, Quantum Physics..."}
                className="rounded-sm pl-9"
              />
            </div>

            <div className="flex flex-wrap gap-2 font-mono text-xs">
              <button
                type="button"
                onClick={resetFilters}
                className={`border px-3.5 py-1.5 font-semibold uppercase tracking-wider transition ${
                  !categorySlug && typeFilter === "all" && !query
                    ? "border-[var(--lms-primary)] bg-[var(--lms-primary)] text-[var(--lms-primary-fg)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--lms-primary)] hover:text-[var(--text-heading)]"
                }`}
              >
                All Tracks
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategorySlug(cat.slug === categorySlug ? "" : cat.slug)}
                  className={`border px-3.5 py-1.5 font-semibold uppercase tracking-wider transition ${
                    categorySlug === cat.slug
                      ? "border-[var(--lms-primary)] bg-[var(--lms-primary)] text-[var(--lms-primary-fg)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:border-[var(--lms-primary)] hover:text-[var(--text-heading)]"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="lws-card space-y-3 py-12 text-center">
              <p className="text-sm font-semibold text-[var(--text-heading)]">No courses match your current search or filter.</p>
              <GlossyButton variant="secondary" onClick={resetFilters}>
                Show All Open Courses
              </GlossyButton>
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((course) => (
                <article key={course.id} className="lws-card group flex flex-col justify-between overflow-hidden">
                  <div>
                    {course.thumbnail ? (
                      <div className="relative h-44 w-full overflow-hidden border-b border-[var(--border-subtle)]">
                        <img
                          src={course.thumbnail}
                          alt={course.title}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <span className="absolute right-3 top-3 border border-[var(--lms-primary)]/50 bg-[var(--surface-card)]/90 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--lms-primary)] backdrop-blur">
                          {course.course_type === "free" ? "FREE TRACK" : "OPEN + PAID"}
                        </span>
                      </div>
                    ) : (
                      <div className="relative flex h-40 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5">
                        <div>
                          <span className="border border-[var(--lms-primary)]/40 bg-[var(--lms-primary)]/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--lms-primary)]">
                            {course.category?.name || course.short_nav_label}
                          </span>
                          <p className="mt-2.5 font-mono text-xl font-extrabold text-[var(--text-heading)]">
                            {course.primary_language?.name || course.short_nav_label}
                          </p>
                        </div>
                        <Code2 className="h-10 w-10 text-[var(--lms-primary)] opacity-75" />
                      </div>
                    )}

                    <div className="space-y-3 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                          {course.level}
                        </span>
                        {wishlistEnabled && (
                          <button
                            type="button"
                            aria-label="Toggle Wishlist"
                            onClick={() => void handleToggleWishlist(course)}
                            className="flex h-8 w-8 items-center justify-center border border-[var(--border-subtle)] bg-[var(--surface-subtle)] transition hover:border-[var(--lms-crimson)]"
                          >
                            <Heart
                              className={`h-4 w-4 ${course.is_wishlisted ? "fill-[var(--lms-crimson)] text-[var(--lms-crimson)]" : "text-[var(--text-muted)]"}`}
                            />
                          </button>
                        )}
                      </div>

                      <h3 className="text-lg font-extrabold text-[var(--text-heading)] transition group-hover:text-[var(--lms-primary)]">
                        {course.title}
                      </h3>
                      <p className="line-clamp-3 text-sm leading-relaxed text-[var(--text-muted)]">
                        {course.short_description}
                      </p>

                      <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 font-mono text-xs">
                        <span className="uppercase text-[var(--text-muted)]">Access Tier</span>
                        <span className="font-bold text-[var(--lms-primary)]">
                          {course.course_type === "free" ? "100% Free" : "Free Topics + Paid Exam"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 px-5 pb-5">
                    <Link
                      href={`/lms/courses/${course.slug}`}
                      className="lws-btn-chamfer inline-flex flex-1 items-center justify-center gap-2 px-4 py-2.5 font-mono text-xs font-bold uppercase tracking-wider"
                    >
                      <span>Start Learning</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    {cartEnabled && course.course_type !== "free" && (
                      <button
                        type="button"
                        onClick={() => void handleAddToCart(course)}
                        className="inline-flex items-center gap-1.5 border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2 font-mono text-xs font-semibold text-[var(--text-heading)] transition hover:border-[var(--lms-sky)] hover:text-[var(--lms-sky)]"
                      >
                        <ShoppingBag className="h-3.5 w-3.5" />
                        <span>{course.is_in_cart ? "In Cart" : "Upgrade"}</span>
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Numbered Study Pathways Box (LWS-Style Asymmetric 2-Column Panel) */}
        <section className="mx-auto w-full max-w-[1280px] px-4 pb-12 sm:px-6">
          <div className="grid gap-8 border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 sm:p-10 lg:grid-cols-12">
            <div className="space-y-5 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
              <div className="space-y-2">
                <p className="inline-flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-widest text-[var(--lms-crimson)]">
                  <Sparkles className="h-3.5 w-3.5" /> LEARNING_WORKFLOW_
                </p>
                <h2 className="text-2xl font-extrabold text-[var(--text-heading)] sm:text-3xl">
                  Structured Study &amp; Research Pathways
                </h2>
                <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                  Read foundational lessons openly at your own pace, then sign in to practice course code, attempt quizzes and exams, and maintain your study history.
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <a
                  href="#catalog"
                  className="flex w-full items-center justify-between border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-[var(--text-heading)] transition hover:border-[var(--lms-primary)] hover:text-[var(--lms-primary)]"
                >
                  <span>Browse Course Curriculum</span>
                  <ArrowRight className="h-4 w-4" />
                </a>
                {lmsUser ? (
                  <Link
                    href="/lms/my-progress"
                    className="flex w-full items-center justify-between border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 font-mono text-xs font-bold uppercase tracking-wider text-[var(--text-heading)] transition hover:border-[var(--lms-sky)] hover:text-[var(--lms-sky)]"
                  >
                    <span>Learner Progress Dashboard</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => dispatch(setAuthModalOpen(true))}
                    className="flex w-full items-center justify-between border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3 text-left font-mono text-xs font-bold uppercase tracking-wider text-[var(--text-heading)] transition hover:border-[var(--lms-sky)] hover:text-[var(--lms-sky)]"
                  >
                    <span>Sign In for Tests &amp; History</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] lg:col-span-8">
              {[
                {
                  num: "01",
                  title: "Open Reading for Free Modules",
                  desc: "Read free courses across Python, AI, Modern Physics, and Aviation Research without signing in—complete with structured chapter navigation.",
                  href: "#catalog",
                },
                {
                  num: "02",
                  title: "Curriculum-Embedded Code Practice",
                  desc: "Interactive code practice opens directly inside relevant course modules exclusively after signing in with your learner account.",
                  href: "#catalog",
                },
                {
                  num: "03",
                  title: "Account-Gated Quizzes, Exams & Continuity",
                  desc: "Course continuation history, daily learning streaks, interactive quizzes, and module exams are enabled once you create an account.",
                  href: "/lms/my-progress",
                },
                {
                  num: "04",
                  title: "Evaluated Research & Domain Credentials",
                  desc: "Complete required topics and graded assessments across specialized courses to earn verifiable completion certificates.",
                  href: "/lms/my-progress",
                },
              ].map((step) => (
                <a
                  key={step.num}
                  href={step.href}
                  className="group flex flex-wrap items-center justify-between gap-4 py-5 transition hover:bg-[var(--surface-subtle)]/50 sm:flex-nowrap sm:px-3"
                >
                  <div className="flex items-center gap-4 sm:gap-6">
                    <span className="lws-outline-num font-mono text-3xl font-black sm:text-4xl">
                      {step.num}
                    </span>
                    <div className="space-y-1">
                      <h3 className="text-base font-extrabold text-[var(--text-heading)] transition group-hover:text-[var(--lms-primary)] sm:text-lg">
                        {step.title}
                      </h3>
                      <p className="font-mono text-xs leading-relaxed text-[var(--text-muted)]">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition group-hover:translate-x-1 group-hover:text-[var(--lms-primary)]" />
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* Section 4: Applied Research & Domain Tracks (Bento Edge Cards) */}
        <section className="mx-auto w-full max-w-[1280px] space-y-8 px-4 pb-14 sm:px-6">
          <div className="space-y-2 text-center">
            <p className="font-mono text-xs font-bold uppercase tracking-widest text-[var(--lms-crimson)]">
              — CORE_DISCIPLINES_
            </p>
            <h2 className="text-2xl font-extrabold text-[var(--text-heading)] sm:text-3xl">
              Research &amp; Engineering Focus Areas
            </h2>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Tall Left Featured Domain Card */}
            <div className="flex flex-col justify-between border border-[var(--border-subtle)] border-b-4 border-b-[var(--lms-crimson)] bg-[var(--surface-card)] p-6 sm:p-8 lg:col-span-6">
              <div className="space-y-4">
                <span className="inline-block border border-[var(--lms-crimson)]/40 bg-[var(--lms-crimson)]/10 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--lms-crimson)]">
                  Physics &amp; Computation
                </span>
                <h3 className="text-2xl font-extrabold text-[var(--text-heading)]">
                  Semiconductor, Nanotechnology &amp; Computational Physics
                </h3>
                <p className="text-sm leading-relaxed text-[var(--text-muted)]">
                  Explore carrier transport, solid-state electronics, nanoscale structures, quantum fundamentals, and modern physics modeling driven by Python computational methods.
                </p>
              </div>

              <div className="mt-6 grid grid-cols-3 gap-3 border-t border-[var(--border-subtle)] pt-5 text-center font-mono">
                <div className="border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
                  <p className="text-sm font-extrabold text-[var(--lms-crimson)]">Semiconductor</p>
                  <p className="text-[10px] uppercase text-[var(--text-muted)]">Device Physics</p>
                </div>
                <div className="border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
                  <p className="text-sm font-extrabold text-[var(--lms-primary)]">Nanotech</p>
                  <p className="text-[10px] uppercase text-[var(--text-muted)]">Quantum Scale</p>
                </div>
                <div className="border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
                  <p className="text-sm font-extrabold text-[var(--lms-sky)]">Modern Physics</p>
                  <p className="text-[10px] uppercase text-[var(--text-muted)]">Simulation</p>
                </div>
              </div>
            </div>

            {/* Right Stack of 3 Edge-Accent Domain Cards */}
            <div className="flex flex-col justify-between gap-4 lg:col-span-6">
              {[
                {
                  badge: "PYTHON & MACHINE LEARNING",
                  title: "Machine Learning & Deep Learning",
                  desc: "Master Python scientific modeling, predictive algorithms, neural architectures, and quantitative data analysis pipelines.",
                  borderAccent: "border-l-[var(--lms-primary)]",
                  badgeColor: "text-[var(--lms-primary)]",
                  icon: CheckCircle2,
                },
                {
                  badge: "INTELLIGENT SYSTEMS",
                  title: "Artificial Intelligence & Agentic AI",
                  desc: "Design reasoning agents, tool-augmented AI workflows, and automated research assistants grounded in real engineering problems.",
                  borderAccent: "border-l-[var(--lms-sky)]",
                  badgeColor: "text-[var(--lms-sky)]",
                  icon: Cpu,
                },
                {
                  badge: "OPERATIONS RESEARCH",
                  title: "Aviation Ground Operations Research",
                  desc: "Apply optimization, turnaround modeling, ramp resource allocation, and operational analytics to real aviation workflows.",
                  borderAccent: "border-l-[var(--lms-indigo)]",
                  badgeColor: "text-[var(--lms-indigo)]",
                  icon: Award,
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className={`flex items-start justify-between gap-4 border border-[var(--border-subtle)] border-l-4 ${item.borderAccent} bg-[var(--surface-card)] p-5 transition hover:bg-[var(--surface-subtle)]`}
                >
                  <div className="space-y-1.5">
                    <span className={`font-mono text-[10px] font-bold uppercase tracking-wider ${item.badgeColor}`}>
                      {item.badge}
                    </span>
                    <h4 className="text-base font-extrabold text-[var(--text-heading)]">{item.title}</h4>
                    <p className="text-xs leading-relaxed text-[var(--text-muted)]">{item.desc}</p>
                  </div>
                  <item.icon className={`h-6 w-6 shrink-0 ${item.badgeColor} opacity-80`} />
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 5: Learners' Review Band (LWS Community Voices Cadence) */}
        <section id="learners-review" className="border-y border-[var(--border-subtle)] bg-[var(--surface-card)] py-12">
          <div className="mx-auto w-full max-w-[1280px] space-y-6 px-4 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono text-xs font-bold uppercase tracking-widest text-[var(--lms-crimson)]">
                  — COMMUNITY_VOICES_
                </p>
                <h2 className="mt-1 text-2xl font-extrabold text-[var(--text-heading)] sm:text-3xl">
                  Learners&apos; Review
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Verified reflections from learners across Python, Machine Learning, Deep &amp; Agentic AI, Physics, and Aviation Research on {academyTitle}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                className="lws-btn-chamfer inline-flex items-center gap-2 px-5 py-2.5 font-mono text-xs font-bold uppercase tracking-wider"
              >
                <Star className="h-3.5 w-3.5 fill-current" />
                <span>Write a Review</span>
              </button>
            </div>

            {reviews.length > 0 ? (
              <LearnerReviewsGrid reviews={reviews} variant="lms" />
            ) : (
              <div className="lws-card py-8 text-center text-sm text-[var(--text-muted)]">
                Be the first learner to share your feedback on {academyTitle}!
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Architectural 3-Column Footer (Zero Back-to-Portfolio Navigation) */}
      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-0 py-10 text-xs text-[var(--text-muted)]">
        <div className="mx-auto grid w-full max-w-[1280px] gap-8 px-4 sm:px-6 md:grid-cols-3">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 font-bold text-[var(--text-heading)]">
              <GraduationCap className="h-5 w-5 text-[var(--lms-primary)]" />
              <span className="text-base">{academyTitle}</span>
            </div>
            <p className="max-w-xs leading-relaxed text-[var(--text-muted)]">
              {siteSettings?.footer_text ||
                "Applied learning across Python, Machine Learning, Deep & Agentic AI, Semiconductor & Modern Physics, Nanotechnology, Computational Physics, and Aviation Ground Operations."}
            </p>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-[var(--text-heading)]">
              CURRICULUM_LINKS_
            </p>
            <ul className="space-y-1.5 font-mono text-xs">
              <li>
                <a href="#catalog" className="hover:text-[var(--lms-primary)]">
                  Open Curriculum
                </a>
              </li>
              <li>
                <Link href="/lms/my-progress" className="hover:text-[var(--lms-primary)]">
                  My Progress &amp; Certificates
                </Link>
              </li>
              <li>
                <a href="#learners-review" className="hover:text-[var(--lms-primary)]">
                  Learners&apos; Review
                </a>
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-[var(--text-heading)]">
              RESEARCH_DOMAINS_
            </p>
            <div className="flex flex-wrap gap-2 font-mono text-[11px]">
              <span className="border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[var(--lms-primary)]">
                Python &amp; ML
              </span>
              <span className="border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[var(--lms-sky)]">
                Deep &amp; Agentic AI
              </span>
              <span className="border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[var(--lms-crimson)]">
                Semiconductor &amp; Nano
              </span>
              <span className="border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[var(--lms-indigo)]">
                Computational Physics
              </span>
              <span className="border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[var(--text-heading)]">
                Aviation Ground Ops
              </span>
            </div>
          </div>
        </div>
      </footer>

      <BottomSheetModal open={reviewOpen} onClose={() => setReviewOpen(false)} title="Write a Learner Review">
        <form onSubmit={handleReviewSubmit} className="space-y-2.5">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <GlossyInput
              label="Your Name"
              placeholder="Enter your full name"
              value={reviewForm.reviewer_name}
              onChange={(e) => setReviewForm({ ...reviewForm, reviewer_name: e.target.value })}
              required
            />
            <GlossyInput
              label="Email (Private)"
              type="email"
              placeholder="you@example.com"
              value={reviewForm.reviewer_email}
              onChange={(e) => setReviewForm({ ...reviewForm, reviewer_email: e.target.value })}
            />
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <GlossyInput
              label="Profession / Track"
              value={reviewForm.profession}
              onChange={(e) => setReviewForm({ ...reviewForm, profession: e.target.value })}
              placeholder="e.g., Data Analyst, MSc Physics"
            />
            <GlossyInput
              label="Location"
              value={reviewForm.location}
              onChange={(e) => setReviewForm({ ...reviewForm, location: e.target.value })}
              placeholder="e.g., Dhaka"
            />
          </div>
          <GlossyInput
            label="Rating (1-5)"
            type="number"
            min={1}
            max={5}
            placeholder="5"
            value={reviewForm.rating}
            onChange={(e) => setReviewForm({ ...reviewForm, rating: Math.min(5, Math.max(1, Number(e.target.value) || 5)) })}
            required
          />
          <GlossyTextarea
            label="Your Experience & Feedback"
            rows={3}
            value={reviewForm.comment}
            onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
            placeholder="Share how the courses, interactive lessons, or assessments helped you..."
            required
          />
          <GlossyButton type="submit" variant="emerald" disabled={submittingReview} className="w-full">
            {submittingReview ? "Submitting Review..." : "Submit Learner Review"}
          </GlossyButton>
        </form>
      </BottomSheetModal>
    </div>
  );
}
