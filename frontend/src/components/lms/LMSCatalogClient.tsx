"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Heart, Search, ShoppingBag } from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { LMSHeader } from "@/components/lms/LMSHeader";
import { apiRequest } from "@/lib/clientApi";
import type { CourseSummary, LMSSiteSettings } from "@/lib/types";
import { setAuthModalOpen, setCounts, useAppDispatch, useAppSelector } from "@/store/store";

export function LMSCatalogClient({
  siteSettings,
  categories,
  initialCourses,
}: {
  siteSettings: LMSSiteSettings | null;
  categories: Array<{ id: number; name: string; slug: string; icon_class: string }>;
  initialCourses: CourseSummary[];
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);

  const [courses, setCourses] = useState<CourseSummary[]>(initialCourses);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "free" | "hybrid" | "paid">("all");
  const [categorySlug, setCategorySlug] = useState("");
  const [toast, setToast] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  const handleToggleWishlist = async (course: CourseSummary) => {
    if (!user) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ is_wishlisted: boolean; wishlist_count: number }>(
      "/api/v1/lms/wishlist/toggle/",
      { method: "POST", body: JSON.stringify({ course_id: course.id }) }
    );
    if (res.ok) {
      setCourses((prev) =>
        prev.map((c) => (c.id === course.id ? { ...c, is_wishlisted: res.data.is_wishlisted } : c))
      );
      dispatch(setCounts({ wishlistCount: res.data.wishlist_count }));
      showToast(res.data.is_wishlisted ? "Added to Wishlist." : "Removed from Wishlist.");
    }
  };

  const handleAddToCart = async (course: CourseSummary) => {
    if (!user) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ count: number }>("/api/v1/lms/cart/add/", {
      method: "POST",
      body: JSON.stringify({ course_id: course.id }),
    });
    if (res.ok) {
      setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, is_in_cart: true } : c)));
      dispatch(setCounts({ cartCount: res.data.count }));
      showToast("Added to Cart. Apply promo codes inside Cart!");
    }
  };

  const filtered = useMemo(() => {
    return courses.filter((c) => {
      const qMatch =
        !query.trim() ||
        c.title.toLowerCase().includes(query.toLowerCase()) ||
        c.short_nav_label.toLowerCase().includes(query.toLowerCase()) ||
        c.short_description.toLowerCase().includes(query.toLowerCase());
      const typeMatch = typeFilter === "all" || c.course_type === typeFilter;
      const catMatch = !categorySlug || c.category?.slug === categorySlug;
      return qMatch && typeMatch && catMatch;
    });
  }, [courses, query, typeFilter, categorySlug]);

  return (
    <div className="min-h-screen">
      <LMSHeader
        siteSettings={siteSettings}
        courses={courses}
        searchValue={query}
        onSearchChange={setQuery}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-400/40 bg-slate-900/95 px-4 py-3 text-xs font-semibold text-emerald-300 shadow-2xl">
          {toast}
        </div>
      )}

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
        <GlassCard className="space-y-4">
          <h1 className="text-3xl font-extrabold text-[var(--text-heading)] sm:text-4xl">
            {siteSettings?.hero_heading || "Learn Python, Data Science, ML & Physics"}
          </h1>
          <p className="max-w-2xl text-sm text-[var(--text-muted)]">{siteSettings?.hero_subtitle}</p>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
              <GlossyInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={siteSettings?.search_placeholder || "Search Python, NumPy, Quantum..."}
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
              {(["all", "free", "hybrid", "paid"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setTypeFilter(tab)}
                  className={`min-h-[40px] rounded-xl px-3.5 capitalize ${
                    typeFilter === tab
                      ? "bg-emerald-600 text-white"
                      : "border border-[var(--border-subtle)] text-[var(--text-muted)]"
                  }`}
                >
                  {tab === "hybrid" ? "Free + Paid" : `${tab} Courses`}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={() => setCategorySlug("")}
              className={`rounded-full px-3 py-1 font-semibold ${
                !categorySlug ? "bg-orange-500 text-white" : "border border-[var(--border-subtle)] text-[var(--text-muted)]"
              }`}
            >
              All Tracks
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategorySlug(cat.slug === categorySlug ? "" : cat.slug)}
                className={`rounded-full px-3 py-1 font-semibold ${
                  categorySlug === cat.slug
                    ? "bg-orange-500 text-white"
                    : "border border-[var(--border-subtle)] text-[var(--text-muted)]"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </GlassCard>

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((course) => (
            <GlassCard key={course.id} className="flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                    {course.short_nav_label} • {course.level}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-amber-400">
                      {course.course_type === "free"
                        ? "FREE"
                        : `${course.pricing.currency} ${course.pricing.final_fee}`}
                    </span>
                    <button
                      type="button"
                      aria-label="Toggle Wishlist"
                      onClick={() => handleToggleWishlist(course)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] hover:border-pink-400"
                    >
                      <Heart
                        className={`h-4 w-4 ${course.is_wishlisted ? "fill-pink-500 text-pink-500" : "text-[var(--text-muted)]"}`}
                      />
                    </button>
                  </div>
                </div>
                <h2 className="text-lg font-bold text-[var(--text-heading)]">{course.title}</h2>
                <p className="line-clamp-3 text-sm text-[var(--text-muted)]">{course.short_description}</p>
              </div>

              <div className="flex flex-wrap gap-2 pt-2">
                <Link href={`/lms/courses/${course.slug}`} className="flex-1">
                  <GlossyButton variant="emerald" className="w-full">
                    Open Course
                  </GlossyButton>
                </Link>
                {course.course_type !== "free" && (
                  <GlossyButton
                    variant={course.is_in_cart ? "secondary" : "primary"}
                    onClick={() => handleAddToCart(course)}
                    className="px-3"
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>{course.is_in_cart ? "In Cart" : "Add to Cart"}</span>
                  </GlossyButton>
                )}
              </div>
            </GlassCard>
          ))}
        </div>
      </main>
    </div>
  );
}
