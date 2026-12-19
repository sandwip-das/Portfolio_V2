"use client";

import React from "react";
import { Quote, Star } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassPrimitives";
import type { ReviewItem } from "@/lib/types";

export function LearnerReviewsGrid({
  reviews,
  variant = "portfolio",
}: {
  reviews: ReviewItem[];
  variant?: "portfolio" | "lms";
}) {
  const isPortfolio = variant === "portfolio";

  return (
    <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 lg:grid-cols-3">
      {reviews.map((rev) => {
        const cardBody = (
          <>
            {/* Top: Comment */}
            <div className="w-full space-y-1.5 text-left">
              <Quote
                className={`h-3 w-3 ${
                  isPortfolio ? "text-teal-300/60" : "text-[var(--accent-emerald)] opacity-70"
                }`}
              />
              <p
                className={`whitespace-pre-line text-sm italic leading-relaxed ${
                  isPortfolio ? "text-slate-100" : "text-[var(--text-prose)]"
                }`}
              >
                &ldquo;{rev.comment}&rdquo;
              </p>
            </div>

            {/* Bottom: Stars + Avatar + Name & Profession */}
            <div
              className={`mt-4 flex w-full flex-col gap-3 border-t pt-3.5 ${
                isPortfolio ? "border-white/15" : "border-[var(--border-subtle)]"
              }`}
            >
              <div className={`flex items-center gap-1 ${isPortfolio ? "text-orange-500" : "text-[var(--lms-primary,#059669)]"}`}>
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`h-3.5 w-3.5 ${
                      i < rev.rating ? "fill-current" : isPortfolio ? "text-slate-600" : "opacity-30"
                    }`}
                  />
                ))}
              </div>

              <div className="flex items-center gap-3 text-left">
                {rev.avatar_image ? (
                  <img
                    src={rev.avatar_image}
                    alt={rev.reviewer_name}
                    className={`h-11 w-11 shrink-0 rounded-full border-2 object-cover shadow ${
                      isPortfolio ? "border-white/25" : "border-[var(--border-subtle)]"
                    }`}
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-emerald-600 text-base font-bold text-white shadow">
                    {rev.reviewer_name.slice(0, 1).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0">
                  <h4
                    className={`truncate text-sm font-bold sm:text-base ${
                      isPortfolio ? "text-white group-hover:text-teal-300" : "text-[var(--text-heading)]"
                    }`}
                  >
                    {rev.reviewer_name}
                  </h4>
                  <p
                    className={`truncate text-xs font-medium ${
                      isPortfolio ? "text-teal-300" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {[rev.profession, rev.location].filter(Boolean).join(" | ") || "Verified Learner"}
                  </p>
                </div>
              </div>
            </div>
          </>
        );

        if (isPortfolio) {
          return (
            <div
              key={rev.id}
              className="group flex w-full flex-col rounded-2xl border border-white/15 bg-gradient-to-br from-teal-500/15 to-emerald-500/5 p-5 backdrop-blur-xl transition duration-300 hover:-translate-y-1 hover:border-teal-400/45"
            >
              {cardBody}
            </div>
          );
        }

        return (
          <div
            key={rev.id}
            className="lws-card group flex w-full flex-col rounded-sm p-5"
          >
            {cardBody}
          </div>
        );
      })}
    </div>
  );
}
