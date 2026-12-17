"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  BookOpenCheck,
  Code2,
  Cpu,
  GraduationCap,
  Heart,
  Layers,
  Quote,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Terminal,
} from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { BottomSheetModal, SliderCarousel } from "@/components/ui/NavigationHelpers";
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

  return (
    <div className="min-h-screen">
      <LMSHeader
        siteSettings={siteSettings}
        courses={courses}
        searchValue={query}
        onSearchChange={setQuery}
        onResetFilters={resetFilters}
      />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl border bg-[var(--surface-card)] px-4 py-3 text-xs font-semibold shadow-2xl ${
            toast.err
              ? "border-rose-500/40 text-[var(--accent-rose)]"
              : "border-emerald-500/40 text-[var(--accent-emerald)]"
          }`}
        >
          {toast.msg}
        </div>
      )}

      <main className="mx-auto w-full max-w-[1680px] space-y-8 px-[47px] py-6 sm:px-[63px] lg:px-[79px]">
        {/* Industry-Grade Split Academy Hero */}
        <section className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-2xl backdrop-blur-xl sm:p-9">
          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-emerald-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-12 h-72 w-72 rounded-full bg-orange-500/10 blur-3xl" />

          <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-emerald-400">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{academyTitle} • Open Free Tutorials + Verified Pathways</span>
              </div>

              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-[var(--text-heading)] sm:text-4xl lg:text-5xl">
                {siteSettings?.hero_heading || "Master Python, Data Science & Computational Physics"}
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
                {siteSettings?.hero_subtitle ||
                  "Start learning free structured lessons right away—no registration required. Sign in to track course completion, solve interactive quizzes, or unlock Paid Certification pathways."}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a href="#catalog">
                  <GlossyButton variant="emerald" className="px-6 py-3">
                    <GraduationCap className="h-4 w-4" />
                    <span>Explore Free Curriculum</span>
                  </GlossyButton>
                </a>
                {lmsUser ? (
                  <Link href="/lms/my-progress">
                    <GlossyButton variant="secondary" className="px-5 py-3">
                      <BookOpenCheck className="h-4 w-4 text-orange-400" />
                      <span>Learner Dashboard</span>
                    </GlossyButton>
                  </Link>
                ) : (
                  <GlossyButton
                    variant="secondary"
                    onClick={() => dispatch(setAuthModalOpen(true))}
                    className="px-5 py-3"
                  >
                    <BookOpenCheck className="h-4 w-4 text-emerald-400" />
                    <span>Sign In for Progress &amp; Tests</span>
                  </GlossyButton>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 text-[11px] font-semibold">
                {["Python 3", "NumPy", "Pandas", "SciPy", "Matplotlib", "Scikit-learn", "Quantum & Solid State"].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--text-muted)]"
                    >
                      {tag}
                    </span>
                  )
                )}
              </div>
            </div>

            {/* Right Interactive Academy Telemetry + Code Preview Box */}
            <div className="space-y-4 lg:col-span-5">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5 shadow-inner">
                <div className="mb-3 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-emerald-400">
                    <Terminal className="h-3.5 w-3.5" /> example_playground.py
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-400">
                    Embedded in Lessons
                  </span>
                </div>
                <pre className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 font-mono text-xs leading-relaxed text-[var(--text-prose)]">
                  <code>{`import numpy as np\nfrom scipy.constants import hbar, e\n\nlevels = np.arange(1, 5)**2 * 0.376\nprint("Quantum energies (eV):", levels)`}</code>
                </pre>

                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-center">
                    <p className="text-xl font-extrabold text-[var(--text-heading)]">{freeCount}</p>
                    <p className="text-[11px] font-medium text-[var(--text-muted)]">Open Tracks</p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-center">
                    <p className="text-xl font-extrabold text-emerald-400">Free</p>
                    <p className="text-[11px] font-medium text-[var(--text-muted)]">Guest Access</p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-center">
                    <p className="text-xl font-extrabold text-amber-400">{certCount}</p>
                    <p className="text-[11px] font-medium text-[var(--text-muted)]">Certificates</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Engineering Learning Pillars Strip */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Layers,
              title: "Structured Study Sidebar",
              desc: "Read free topics without login—complete with diagrams, formulas, video, and Next/Prev navigation.",
              color: "text-emerald-400",
            },
            {
              icon: Cpu,
              title: "In-Lesson Python Playgrounds",
              desc: "Interactive 'Try it Yourself' playgrounds embedded directly inside each topic where Python applies.",
              color: "text-sky-400",
            },
            {
              icon: Code2,
              title: "Free Practice vs Paid Exams",
              desc: "Unified single course syllabus: free topics open to all, while paid modules & exams unlock via Paid Courses.",
              color: "text-orange-400",
            },
            {
              icon: Award,
              title: "Verified Certificates",
              desc: "Complete paid tier assessments and 3-retake final exams to earn percentage-verified certificates.",
              color: "text-amber-400",
            },
          ].map((pillar) => (
            <GlassCard key={pillar.title} className="space-y-2 p-5">
              <div className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] ${pillar.color}`}>
                <pillar.icon className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-bold text-[var(--text-heading)]">{pillar.title}</h2>
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">{pillar.desc}</p>
            </GlassCard>
          ))}
        </section>

        {/* Structured Course Filter & Open Catalog (Paid-only course cards excluded from landing page) */}
        <section id="catalog" className="space-y-5">
          <GlassCard className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-[var(--text-heading)] sm:text-2xl">
                  Open Curriculum &amp; Interactive Courses
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Start any course freely without registration. Paid-only courses &amp; certification upgrades are available in the{" "}
                  <strong className="text-orange-400">Paid Courses</strong> menu above.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                {(["all", "free", "hybrid"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setTypeFilter(tab)}
                    className={`min-h-[38px] rounded-xl px-3.5 capitalize transition ${
                      typeFilter === tab
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-emerald-400"
                    }`}
                  >
                    {tab === "hybrid" ? "Free + Paid Tier" : tab === "free" ? "100% Free" : "All Open Courses"}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <GlossyInput
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={siteSettings?.search_placeholder || "Search Python, NumPy, Pandas, Quantum Physics..."}
                  className="pl-9"
                />
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
                    !categorySlug && typeFilter === "all" && !query
                      ? "bg-orange-500 text-white"
                      : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-orange-400"
                  }`}
                >
                  All Tracks
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategorySlug(cat.slug === categorySlug ? "" : cat.slug)}
                    className={`rounded-full px-3.5 py-1.5 font-semibold transition ${
                      categorySlug === cat.slug
                        ? "bg-orange-500 text-white"
                        : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-orange-400"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>
            </div>
          </GlassCard>

          {filtered.length === 0 ? (
            <GlassCard className="space-y-3 py-12 text-center">
              <p className="text-sm font-semibold text-[var(--text-heading)]">No courses match your current search or filter.</p>
              <GlossyButton variant="secondary" onClick={resetFilters}>
                Show All Open Courses
              </GlossyButton>
            </GlassCard>
          ) : (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((course) => (
                <GlassCard key={course.id} className="group flex flex-col justify-between overflow-hidden p-0">
                  <div>
                    {course.thumbnail ? (
                      <div className="relative h-44 w-full overflow-hidden border-b border-[var(--border-subtle)]">
                        <img
                          src={course.thumbnail}
                          alt={course.title}
                          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                        />
                        <span className="absolute left-3 top-3 rounded-full bg-slate-950/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300 backdrop-blur">
                          {course.short_nav_label}
                        </span>
                      </div>
                    ) : (
                      <div className="flex h-36 items-center justify-between border-b border-[var(--border-subtle)] bg-gradient-to-br from-emerald-500/15 via-slate-900/30 to-orange-500/10 p-5">
                        <div>
                          <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                            {course.category?.name || course.short_nav_label}
                          </span>
                          <p className="mt-2 font-mono text-lg font-extrabold text-[var(--text-heading)]">
                            {course.primary_language?.name || course.short_nav_label}
                          </p>
                        </div>
                        <Code2 className="h-10 w-10 text-emerald-400/70" />
                      </div>
                    )}

                    <div className="space-y-3 p-5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--text-muted)]">
                            {course.level}
                          </span>
                          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
                            {course.course_type === "free" ? "FREE" : "FREE TOPICS + PAID TIER"}
                          </span>
                        </div>

                        {wishlistEnabled && (
                          <button
                            type="button"
                            aria-label="Toggle Wishlist"
                            onClick={() => void handleToggleWishlist(course)}
                            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--border-subtle)] hover:border-pink-400"
                          >
                            <Heart
                              className={`h-4 w-4 ${course.is_wishlisted ? "fill-pink-500 text-pink-500" : "text-[var(--text-muted)]"}`}
                            />
                          </button>
                        )}
                      </div>

                      <h3 className="text-lg font-bold text-[var(--text-heading)] transition group-hover:text-emerald-400">
                        {course.title}
                      </h3>
                      <p className="line-clamp-3 text-sm leading-relaxed text-[var(--text-muted)]">
                        {course.short_description}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] px-5 py-4">
                    <Link href={`/lms/courses/${course.slug}`} className="flex-1">
                      <GlossyButton variant="emerald" className="w-full">
                        <span>Start Learning</span>
                        <ArrowRight className="h-4 w-4" />
                      </GlossyButton>
                    </Link>
                    {cartEnabled && course.course_type !== "free" && (
                      <GlossyButton
                        variant={course.is_in_cart ? "secondary" : "primary"}
                        onClick={() => void handleAddToCart(course)}
                        className="px-3.5"
                      >
                        <ShoppingBag className="h-4 w-4" />
                        <span>{course.is_in_cart ? "In Cart" : "Upgrade"}</span>
                      </GlossyButton>
                    )}
                  </div>
                </GlassCard>
              ))}
            </div>
          )}
        </section>

        {/* Learners' Review Section */}
        <section id="learners-review" className="space-y-6 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6">
            <div>
              <h2 className="text-2xl font-extrabold text-[var(--text-heading)] sm:text-3xl">
                Learners&apos; Review
              </h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Feedback shared by learners studying Python, Data Science, and Physics on {academyTitle}.
              </p>
            </div>
            <GlossyButton variant="emerald" onClick={() => setReviewOpen(true)}>
              <Star className="h-4 w-4 fill-current text-amber-200" />
              <span>Write a Review</span>
            </GlossyButton>
          </div>

          {reviews.length > 0 ? (
            <SliderCarousel
              autoPlayMs={4800}
              itemClassName="w-[78%] max-w-[280px] shrink-0 snap-start sm:w-[265px] lg:w-[275px]"
            >
              {reviews.map((rev) => (
                <GlassCard
                  key={rev.id}
                  className="flex min-h-[350px] flex-col items-center justify-between p-5 text-center sm:min-h-[370px]"
                >
                  <div className="flex flex-col items-center space-y-2.5">
                    {rev.avatar_image ? (
                      <img
                        src={rev.avatar_image}
                        alt={rev.reviewer_name}
                        className="h-14 w-14 rounded-full border-2 border-[var(--border-subtle)] object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-lg font-bold text-white">
                        {rev.reviewer_name.slice(0, 1).toUpperCase()}
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="truncate text-base font-bold text-[var(--text-heading)]">{rev.reviewer_name}</p>
                      <p className="truncate text-xs text-[var(--text-muted)]">
                        {[rev.profession, rev.location].filter(Boolean).join(" • ") || "Verified Learner"}
                      </p>
                    </div>

                    <div className="flex items-center justify-center gap-1 text-amber-500">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`h-3.5 w-3.5 ${i < rev.rating ? "fill-current" : "opacity-30"}`} />
                      ))}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-1 flex-col justify-center border-t border-[var(--border-subtle)] pt-3">
                    <Quote className="mx-auto mb-1.5 h-4 w-4 text-[var(--accent-emerald)] opacity-60" />
                    <p className="line-clamp-6 text-xs italic leading-relaxed text-[var(--text-prose)] sm:text-sm">
                      &ldquo;{rev.comment}&rdquo;
                    </p>
                  </div>
                </GlassCard>
              ))}
            </SliderCarousel>
          ) : (
            <GlassCard className="py-8 text-center text-sm text-[var(--text-muted)]">
              Be the first learner to share your feedback on {academyTitle}!
            </GlassCard>
          )}
        </section>
      </main>

      {siteSettings?.footer_text && (
        <footer className="border-t border-[var(--border-subtle)] py-5 text-center text-xs text-[var(--text-muted)]">
          <div className="mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">{siteSettings.footer_text}</div>
        </footer>
      )}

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
            placeholder="Share how the courses, Python playground, or assessments helped you..."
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
