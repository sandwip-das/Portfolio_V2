"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart, Search, ShoppingBag } from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { LMSHeader } from "@/components/lms/LMSHeader";
import { resolveLMSTitle } from "@/lib/branding";
import { apiRequest } from "@/lib/clientApi";
import type { CourseSummary, LMSSiteSettings } from "@/lib/types";
import { setAuthModalOpen, setCounts, useAppDispatch, useAppSelector } from "@/store/store";

export function LMSCatalogClient({
  siteSettings,
  categories,
  initialCourses,
  initialQuery = "",
  initialType = "all",
  initialCategory = "",
}: {
  siteSettings: LMSSiteSettings | null;
  categories: Array<{ id: number; name: string; slug: string; icon_class: string }>;
  initialCourses: CourseSummary[];
  initialQuery?: string;
  initialType?: "all" | "free" | "hybrid" | "paid";
  initialCategory?: string;
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const userId = user?.id ?? null;
  const prevUserIdRef = useRef<number | null>(userId);

  const [courses, setCourses] = useState<CourseSummary[]>(initialCourses);
  const [query, setQuery] = useState(initialQuery);
  const [typeFilter, setTypeFilter] = useState<"all" | "free" | "hybrid" | "paid">(initialType);
  const [categorySlug, setCategorySlug] = useState(initialCategory);
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setTypeFilter(initialType);
  }, [initialType]);

  useEffect(() => {
    setCategorySlug(initialCategory);
  }, [initialCategory]);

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

  const showToast = (msg: string, err = false) => {
    setToast({ msg, err });
    setTimeout(() => setToast(null), 3500);
  };

  const handleToggleWishlist = async (course: CourseSummary) => {
    if (!user) {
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
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
    } else {
      showToast(res.data.detail || "Unable to update Wishlist.", true);
    }
  };

  const handleAddToCart = async (course: CourseSummary) => {
    if (!user) {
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
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
    } else {
      showToast(res.data.detail || "Unable to add course to Cart.", true);
    }
  };

  const resetFilters = () => {
    setQuery("");
    setTypeFilter("all");
    setCategorySlug("");
  };

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return courses.filter((c) => {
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
  }, [courses, query, typeFilter, categorySlug]);

  const wishlistEnabled = siteSettings?.enable_wishlist ?? true;
  const cartEnabled = siteSettings?.enable_cart_and_promo ?? true;

  return (
    <div className="min-h-screen">
      <LMSHeader
        siteSettings={siteSettings}
        courses={courses}
        searchValue={query}
        onSearchChange={setQuery}
      />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-3 text-xs font-semibold shadow-2xl ${
            toast.err
              ? "border-rose-400/40 bg-slate-900/95 text-rose-300"
              : "border-emerald-400/40 bg-slate-900/95 text-emerald-300"
          }`}
        >
          {toast.msg}
        </div>
      )}

      <main className="mx-auto w-full max-w-[1440px] space-y-6 px-3 py-6 sm:px-4">
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-2xl font-extrabold text-[var(--text-heading)] sm:text-4xl">
              {siteSettings?.hero_heading || `${resolveLMSTitle(siteSettings?.academy_name)} — Python, Data Science & Physics`}
            </h1>
          </div>
          <p className="max-w-3xl text-sm text-[var(--text-muted)]">{siteSettings?.hero_subtitle}</p>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1 md:hidden">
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
                  className={`min-h-[38px] rounded-xl px-3.5 capitalize transition ${
                    typeFilter === tab
                      ? "bg-emerald-600 text-white"
                      : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-emerald-400"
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
              onClick={resetFilters}
              className={`rounded-full px-3 py-1 font-semibold transition ${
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
                className={`rounded-full px-3 py-1 font-semibold transition ${
                  categorySlug === cat.slug
                    ? "bg-orange-500 text-white"
                    : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-orange-400"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </GlassCard>

        {filtered.length === 0 ? (
          <GlassCard className="space-y-3 py-10 text-center">
            <p className="text-sm font-semibold text-[var(--text-heading)]">No courses match your current search or filter.</p>
            <GlossyButton variant="secondary" onClick={resetFilters}>
              Show All Courses
            </GlossyButton>
          </GlassCard>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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
                      {wishlistEnabled && (
                        <button
                          type="button"
                          aria-label="Toggle Wishlist"
                          onClick={() => void handleToggleWishlist(course)}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] hover:border-pink-400"
                        >
                          <Heart
                            className={`h-4 w-4 ${course.is_wishlisted ? "fill-pink-500 text-pink-500" : "text-[var(--text-muted)]"}`}
                          />
                        </button>
                      )}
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
                  {cartEnabled && course.course_type !== "free" && (
                    <GlossyButton
                      variant={course.is_in_cart ? "secondary" : "primary"}
                      onClick={() => void handleAddToCart(course)}
                      className="px-3"
                    >
                      <ShoppingBag className="h-4 w-4" />
                      <span>{course.is_in_cart ? "View in Cart" : "Add to Cart"}</span>
                    </GlossyButton>
                  )}
                </div>
              </GlassCard>
            ))}
          </div>
        )}
      </main>

      {siteSettings?.footer_text && (
        <footer className="border-t border-[var(--border-subtle)] py-5 text-center text-xs text-[var(--text-muted)]">
          <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-4">{siteSettings.footer_text}</div>
        </footer>
      )}
    </div>
  );
}
