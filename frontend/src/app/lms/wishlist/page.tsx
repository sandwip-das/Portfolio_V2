"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Heart, ShoppingBag, Trash2 } from "lucide-react";
import { LMSHeader } from "@/components/lms/LMSHeader";
import { GlassCard, GlossyButton } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
import type { CourseSummary } from "@/lib/types";
import { setAuthModalOpen, setCounts, useAppDispatch, useAppSelector } from "@/store/store";

export default function LMSWishlistPage() {
  const dispatch = useAppDispatch();
  const { user, checked } = useAppSelector((s) => s.auth);
  const [items, setItems] = useState<Array<{ id: number; course: CourseSummary }>>([]);
  const [msg, setMsg] = useState("");

  const loadWishlist = async () => {
    const res = await apiRequest<{ items: Array<{ id: number; course: CourseSummary }> }>("/api/v1/lms/wishlist/");
    if (res.ok) {
      setItems(res.data.items || []);
      dispatch(setCounts({ wishlistCount: (res.data.items || []).length }));
    }
  };

  useEffect(() => {
    if (user) void loadWishlist();
  }, [user]);

  const handleRemove = async (courseId: number) => {
    const res = await apiRequest<{ wishlist_count: number }>("/api/v1/lms/wishlist/toggle/", {
      method: "POST",
      body: JSON.stringify({ course_id: courseId }),
    });
    if (res.ok) {
      setItems((prev) => prev.filter((item) => item.course.id !== courseId));
      dispatch(setCounts({ wishlistCount: res.data.wishlist_count }));
    }
  };

  const handleMoveToCart = async (courseId: number) => {
    const res = await apiRequest<{ count: number }>(`/api/v1/lms/wishlist/${courseId}/move-to-cart/`, {
      method: "POST",
    });
    if (res.ok) {
      const next = items.filter((item) => item.course.id !== courseId);
      setItems(next);
      dispatch(setCounts({ wishlistCount: next.length, cartCount: res.data.count }));
      setMsg("Moved course to Cart.");
    }
  };

  return (
    <div className="min-h-screen">
      <LMSHeader siteSettings={null} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[var(--text-heading)]">
            <Heart className="h-6 w-6 text-pink-500" /> My Course Wishlist
          </h1>
          <Link href="/lms">
            <GlossyButton variant="secondary">Browse Catalog</GlossyButton>
          </Link>
        </div>

        {msg && <p className="rounded-xl bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-400">{msg}</p>}

        {checked && !user ? (
          <GlassCard className="space-y-4 text-center">
            <p className="text-sm text-[var(--text-muted)]">Sign in with your email to view and save courses in your Wishlist.</p>
            <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>Sign In with Email</GlossyButton>
          </GlassCard>
        ) : items.length === 0 ? (
          <GlassCard className="text-center text-sm text-[var(--text-muted)]">
            Your Wishlist is empty. Click the heart icon on any course in the LMS catalog to save it here.
          </GlassCard>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map(({ id, course }) => (
              <GlassCard key={id} className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-[var(--text-heading)]">{course.title}</h2>
                    <p className="text-xs text-amber-400">
                      {course.course_type === "free" ? "FREE" : `${course.pricing.currency} ${course.pricing.final_fee}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove from Wishlist"
                    onClick={() => handleRemove(course.id)}
                    className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="flex gap-2">
                  <Link href={`/lms/courses/${course.slug}`} className="flex-1">
                    <GlossyButton variant="secondary" className="w-full">View Syllabus</GlossyButton>
                  </Link>
                  {course.course_type !== "free" && (
                    <GlossyButton onClick={() => handleMoveToCart(course.id)}>
                      <ShoppingBag className="h-4 w-4" /> Move to Cart
                    </GlossyButton>
                  )}
                </div>
              </GlassCard>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
