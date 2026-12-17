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
  Search,
  ShoppingBag,
  Star,
  Terminal,
} from "lucide-react";
import { GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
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

      <main className="mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">
        <div className="border-x border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
          {/* Flush Two-Column W3Schools-Style Hero + Example Panel */}
          <section className="grid gap-0 border-b border-[var(--border-subtle)] lg:grid-cols-12">
            <div className="space-y-5 p-6 sm:p-8 lg:col-span-7 lg:border-r lg:border-[var(--border-subtle)] lg:p-10">
              <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-emerald)]">
                {academyTitle} &bull; Open Free Tutorials &amp; Verified Pathways
              </p>

              <h1 className="text-3xl font-bold leading-tight tracking-tight text-[var(--text-heading)] sm:text-4xl lg:text-5xl">
                {siteSettings?.hero_heading || "Master Python, Data Science & Computational Physics"}
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-prose)] sm:text-base">
                {siteSettings?.hero_subtitle ||
                  "Start learning free structured lessons right away—no registration required. Sign in to track course completion, solve interactive quizzes, or unlock Paid Certification pathways."}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <a
                  href="#catalog"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-[5px] bg-[#04AA6D] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#059862]"
                >
                  <GraduationCap className="h-4 w-4" />
                  <span>Explore Free Curriculum</span>
                </a>
                {lmsUser ? (
                  <Link
                    href="/lms/my-progress"
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-5 py-2.5 text-sm font-semibold text-[var(--text-heading)] transition hover:border-[#04AA6D]"
                  >
                    <BookOpenCheck className="h-4 w-4 text-orange-400" />
                    <span>Learner Dashboard</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => dispatch(setAuthModalOpen(true))}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-5 py-2.5 text-sm font-semibold text-[var(--text-heading)] transition hover:border-[#04AA6D]"
                  >
                    <BookOpenCheck className="h-4 w-4 text-[var(--accent-emerald)]" />
                    <span>Sign In for Progress &amp; Tests</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-semibold">
                {["Python 3", "NumPy", "Pandas", "SciPy", "Matplotlib", "Scikit-learn", "Quantum & Solid State"].map(
                  (tag) => (
                    <span
                      key={tag}
                      className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[var(--text-muted)]"
                    >
                      {tag}
                    </span>
                  )
                )}
              </div>
            </div>

            {/* Right Interactive Academy Telemetry + Example Box (flush) */}
            <div className="flex flex-col justify-between space-y-5 bg-[var(--surface-subtle)] p-6 sm:p-8 lg:col-span-5">
              <div>
                <div className="mb-2.5 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono font-bold text-[var(--text-heading)]">
                    <Terminal className="h-3.5 w-3.5 text-[var(--accent-emerald)]" /> Python Scientific Example
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--accent-emerald)]">
                    Embedded in Lessons
                  </span>
                </div>
                <div className="border-l-4 border-l-[#04AA6D] bg-[var(--surface-card)] p-3.5">
                  <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-[var(--text-prose)]">
                    <code>{`import numpy as np\nfrom scipy.constants import hbar, e\n\nlevels = np.arange(1, 5)**2 * 0.376\nprint("Quantum energies (eV):", levels)`}</code>
                  </pre>
                </div>
                {landingCourses[0] && (
                  <Link
                    href={`/lms/courses/${landingCourses[0].slug}`}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-[5px] bg-[#04AA6D] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#059862]"
                  >
                    <span>Try in Workspace &raquo;</span>
                  </Link>
                )}
              </div>

              <div className="grid grid-cols-3 gap-0 divide-x divide-[var(--border-subtle)] border border-[var(--border-subtle)] bg-[var(--surface-card)]">
                <div className="p-3 text-center">
                  <p className="text-xl font-extrabold text-[var(--text-heading)]">{freeCount}</p>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Open Tracks</p>
                </div>
                <div className="p-3 text-center">
                  <p className="text-xl font-extrabold text-emerald-400">Free</p>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Guest Access</p>
                </div>
                <div className="p-3 text-center">
                  <p className="text-xl font-extrabold text-indigo-400">{certCount}</p>
                  <p className="text-[11px] font-medium text-[var(--text-muted)]">Certificates</p>
                </div>
              </div>
            </div>
          </section>

          {/* Flush 4-Column Engineering Learning Pillars Strip */}
          <section className="grid gap-0 divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] sm:grid-cols-2 sm:divide-x lg:grid-cols-4 lg:divide-y-0">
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
                color: "text-indigo-400",
              },
            ].map((pillar) => (
              <div key={pillar.title} className="space-y-2 p-5">
                <div className="flex items-center gap-2.5">
                  <pillar.icon className={`h-5 w-5 shrink-0 ${pillar.color}`} />
                  <h2 className="text-sm font-bold text-[var(--text-heading)]">{pillar.title}</h2>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">{pillar.desc}</p>
              </div>
            ))}
          </section>

          {/* W3Schools-Style Left Track Sidebar + Flush Curriculum Catalog */}
          <section id="catalog" className="flex flex-col border-b border-[var(--border-subtle)] lg:flex-row">
            {/* Left Sidebar Index (zero gap to right panel) */}
            <aside className="w-full shrink-0 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] lg:w-[250px] lg:border-b-0 lg:border-r xl:w-[270px]">
              <div className="border-b border-[var(--border-subtle)] px-4 py-3">
                <h2 className="text-[15px] font-bold text-[var(--text-heading)]">Tutorials &amp; Tracks</h2>
              </div>
              <div className="py-1">
                <button
                  type="button"
                  onClick={resetFilters}
                  className={`flex w-full items-center justify-between px-4 py-2 text-left text-[13.5px] transition ${
                    !categorySlug && typeFilter === "all" && !query
                      ? "bg-[#04AA6D] font-semibold text-white"
                      : "text-[var(--text-prose)] hover:bg-[var(--border-subtle)]/40"
                  }`}
                >
                  <span>All Open Tracks</span>
                  <span className="text-[11px] opacity-80">{landingCourses.length}</span>
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategorySlug(cat.slug === categorySlug ? "" : cat.slug)}
                    className={`flex w-full items-center justify-between px-4 py-2 text-left text-[13.5px] transition ${
                      categorySlug === cat.slug
                        ? "bg-[#04AA6D] font-semibold text-white"
                        : "text-[var(--text-prose)] hover:bg-[var(--border-subtle)]/40"
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                  </button>
                ))}
              </div>

              <div className="border-t border-[var(--border-subtle)] px-4 py-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Quick Course Links
                </p>
              </div>
              <div className="pb-3">
                {landingCourses.map((c) => (
                  <Link
                    key={c.id}
                    href={`/lms/courses/${c.slug}`}
                    className="block truncate px-4 py-1.5 text-[13px] text-[var(--text-prose)] transition hover:bg-[var(--border-subtle)]/40 hover:text-[var(--text-heading)]"
                  >
                    {c.title}
                  </Link>
                ))}
              </div>
            </aside>

            {/* Right Main Catalog Panel */}
            <div className="min-w-0 flex-1">
              <div className="space-y-4 border-b border-[var(--border-subtle)] p-5 sm:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
                      Open Curriculum &amp; Interactive Courses
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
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
                        className={`min-h-[36px] rounded-[5px] px-3.5 capitalize transition ${
                          typeFilter === tab
                            ? "bg-[#04AA6D] text-white"
                            : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[#04AA6D]"
                        }`}
                      >
                        {tab === "hybrid" ? "Free + Paid Tier" : tab === "free" ? "100% Free" : "All Open Courses"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                  <GlossyInput
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={siteSettings?.search_placeholder || "Search Python, NumPy, Pandas, Quantum Physics..."}
                    className="pl-9"
                  />
                </div>
              </div>

              <div
                className="border-b px-5 py-3 text-xs font-medium text-[var(--text-heading)] sm:px-7"
                style={{ backgroundColor: "var(--w3-mint-bg)", borderColor: "var(--w3-mint-border)" }}
              >
                Click any course below to enter the structured sidebar tutorial workspace with free lessons, diagrams, and interactive Python &ldquo;Try it Yourself&rdquo; labs.
              </div>

              {filtered.length === 0 ? (
                <div className="space-y-3 py-12 text-center">
                  <p className="text-sm font-semibold text-[var(--text-heading)]">No courses match your current search or filter.</p>
                  <GlossyButton variant="secondary" onClick={resetFilters}>
                    Show All Open Courses
                  </GlossyButton>
                </div>
              ) : (
                <div className="grid gap-0 md:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((course) => (
                    <div
                      key={course.id}
                      className="group flex flex-col justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-card)] md:border-r"
                    >
                      <div>
                        {course.thumbnail ? (
                          <div className="relative h-44 w-full overflow-hidden border-b border-[var(--border-subtle)]">
                            <img
                              src={course.thumbnail}
                              alt={course.title}
                              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                            />
                            <span className="absolute left-3 top-3 rounded-[4px] bg-slate-950/80 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300 backdrop-blur">
                              {course.short_nav_label}
                            </span>
                          </div>
                        ) : (
                          <div className="flex h-36 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5">
                            <div>
                              <span className="rounded-[4px] border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                {course.category?.name || course.short_nav_label}
                              </span>
                              <p className="mt-2 font-mono text-lg font-extrabold text-[var(--text-heading)]">
                                {course.primary_language?.name || course.short_nav_label}
                              </p>
                            </div>
                            <Code2 className="h-10 w-10 text-emerald-400/70" />
                          </div>
                        )}

                        <div className="space-y-2.5 p-5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-[4px] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-semibold capitalize text-[var(--text-muted)]">
                                {course.level}
                              </span>
                              <span className="rounded-[4px] bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-400">
                                {course.course_type === "free" ? "FREE" : "FREE TOPICS + PAID TIER"}
                              </span>
                            </div>

                            {wishlistEnabled && (
                              <button
                                type="button"
                                aria-label="Toggle Wishlist"
                                onClick={() => void handleToggleWishlist(course)}
                                className="flex h-8 w-8 items-center justify-center rounded-[5px] border border-[var(--border-subtle)] hover:border-pink-400"
                              >
                                <Heart
                                  className={`h-4 w-4 ${course.is_wishlisted ? "fill-pink-500 text-pink-500" : "text-[var(--text-muted)]"}`}
                                />
                              </button>
                            )}
                          </div>

                          <h3 className="text-lg font-bold text-[var(--text-heading)] transition group-hover:text-[#04AA6D]">
                            {course.title}
                          </h3>
                          <p className="line-clamp-3 text-sm leading-relaxed text-[var(--text-muted)]">
                            {course.short_description}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] px-5 py-3.5">
                        <Link
                          href={`/lms/courses/${course.slug}`}
                          className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-[5px] bg-[#04AA6D] px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-[#059862]"
                        >
                          <span>Start Learning</span>
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                        {cartEnabled && course.course_type !== "free" && (
                          <GlossyButton
                            variant={course.is_in_cart ? "secondary" : "primary"}
                            onClick={() => void handleAddToCart(course)}
                            className="rounded-[5px] px-3.5"
                          >
                            <ShoppingBag className="h-4 w-4" />
                            <span>{course.is_in_cart ? "In Cart" : "Upgrade"}</span>
                          </GlossyButton>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Learners' Review Section (flush directly beneath curriculum) */}
          <section id="learners-review">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-5 sm:px-8">
              <div>
                <h2 className="text-2xl font-bold text-[var(--text-heading)] sm:text-3xl">
                  Learners&apos; Review
                </h2>
                <p className="mt-1 text-sm text-[var(--text-muted)]">
                  Feedback shared by learners studying Python, Data Science, and Physics on {academyTitle}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[5px] bg-[#04AA6D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059862]"
              >
                <Star className="h-4 w-4 fill-current text-white" />
                <span>Write a Review</span>
              </button>
            </div>

            <div className="p-5 sm:p-8">
              {reviews.length > 0 ? (
                <LearnerReviewsGrid reviews={reviews} variant="lms" />
              ) : (
                <div className="py-8 text-center text-sm text-[var(--text-muted)]">
                  Be the first learner to share your feedback on {academyTitle}!
                </div>
              )}
            </div>
          </section>
        </div>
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
