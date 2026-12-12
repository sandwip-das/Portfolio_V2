"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronDown,
  GraduationCap,
  Heart,
  Search,
  ShoppingBag,
  Terminal,
} from "lucide-react";
import { GlossyButton } from "@/components/ui/GlassPrimitives";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ThreeDotMenu } from "@/components/ui/NavigationHelpers";
import { apiRequest } from "@/lib/clientApi";
import type { CourseSummary, LMSSiteSettings } from "@/lib/types";
import { setAuthModalOpen, setCounts, useAppDispatch, useAppSelector } from "@/store/store";

export function LMSHeader({
  siteSettings,
  courses = [],
  onSearchChange,
  searchValue = "",
}: {
  siteSettings: LMSSiteSettings | null;
  courses?: CourseSummary[];
  onSearchChange?: (q: string) => void;
  searchValue?: string;
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const { wishlistCount, cartCount } = useAppSelector((s) => s.commerce);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    if (user) {
      void apiRequest<{ wishlist_count?: number; cart_count?: number }>("/api/v1/lms/my-progress/").then((res) => {
        if (res.ok) {
          dispatch(
            setCounts({
              wishlistCount: res.data.wishlist_count ?? 0,
              cartCount: res.data.cart_count ?? 0,
            })
          );
        }
      });
    }
  }, [user, dispatch]);

  const subjectTabs = courses.filter((c) => c.show_in_tech_bar);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/lms" className="flex items-center gap-2 font-bold text-[var(--text-heading)]">
            <GraduationCap className="h-6 w-6 text-emerald-500" />
            <span className="hidden sm:inline">{siteSettings?.academy_name || "Scientific LMS"}</span>
          </Link>

          <div className="relative">
            <button
              type="button"
              onClick={() => setDropdownOpen((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 text-xs font-semibold text-[var(--text-heading)] hover:bg-white/10"
            >
              <span>Courses</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {dropdownOpen && (
              <div className="glass-surface absolute left-0 z-50 mt-2 grid w-[300px] gap-2 rounded-2xl p-3 shadow-2xl sm:w-[540px] sm:grid-cols-2">
                {courses.slice(0, 8).map((c) => (
                  <Link
                    key={c.id}
                    href={`/lms/courses/${c.slug}`}
                    onClick={() => setDropdownOpen(false)}
                    className="rounded-xl border border-[var(--border-subtle)] p-2.5 transition hover:border-emerald-400"
                  >
                    <p className="text-xs font-bold text-[var(--text-heading)]">{c.title}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {c.course_type === "free" ? "Free" : `${c.pricing.currency} ${c.pricing.final_fee}`}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <nav className="hidden items-center gap-1 lg:flex">
            <Link href="/lms?course_type=paid" className="rounded-xl px-2.5 py-2 text-xs font-medium hover:text-orange-400">
              Paid Courses
            </Link>
            <Link href="/lms/playground" className="inline-flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium hover:text-emerald-400">
              <Terminal className="h-3.5 w-3.5" />
              <span>Playground</span>
            </Link>
            <Link href="/lms/my-progress" className="rounded-xl px-2.5 py-2 text-xs font-medium hover:text-orange-400">
              My Progress
            </Link>
            <Link href="/lms/my-progress#certificates" className="rounded-xl px-2.5 py-2 text-xs font-medium hover:text-orange-400">
              Certificates
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {onSearchChange && (
            <div className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={siteSettings?.search_placeholder || "Search courses..."}
                className="glossy-field h-9 w-44 rounded-xl pl-8 pr-3 text-xs lg:w-56"
              />
            </div>
          )}

          {/* Wishlist button — always visible on LMS URL visits & logins */}
          {(siteSettings?.enable_wishlist ?? true) && (
            <Link
              href="/lms/wishlist"
              aria-label="Wishlist"
              className="relative flex h-10 min-w-[40px] items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-semibold hover:border-pink-400"
            >
              <Heart className="h-4 w-4 text-pink-500" />
              <span className="hidden sm:inline">Wishlist</span>
              {wishlistCount > 0 && (
                <span className="rounded-full bg-pink-600 px-1.5 text-[10px] font-bold text-white">
                  {wishlistCount}
                </span>
              )}
            </Link>
          )}

          {/* Cart button */}
          {(siteSettings?.enable_cart_and_promo ?? true) && (
            <Link
              href="/lms/cart"
              aria-label="Course Cart"
              className="relative flex h-10 min-w-[40px] items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-semibold hover:border-orange-400"
            >
              <ShoppingBag className="h-4 w-4 text-orange-400" />
              <span className="hidden sm:inline">Cart</span>
              {cartCount > 0 && (
                <span className="rounded-full bg-orange-600 px-1.5 text-[10px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </Link>
          )}

          {(siteSettings?.allow_theme_toggle ?? true) && <ThemeToggle scope="lms" />}

          <Link href={siteSettings?.portfolio_home_url || "/"} className="hidden xl:inline-flex">
            <GlossyButton variant="secondary" className="min-h-[38px] px-2.5 py-1.5 text-xs">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{siteSettings?.back_to_portfolio_label || "Portfolio"}</span>
            </GlossyButton>
          </Link>

          {!user ? (
            <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="min-h-[38px] px-3 py-1.5 text-xs">
              Sign In
            </GlossyButton>
          ) : (
            <ThreeDotMenu
              actions={[
                { label: "My Progress", onClick: () => (window.location.href = "/lms/my-progress") },
                { label: "Wishlist", onClick: () => (window.location.href = "/lms/wishlist") },
                { label: "Course Cart", onClick: () => (window.location.href = "/lms/cart") },
                { label: "Python Playground", onClick: () => (window.location.href = "/lms/playground") },
                { label: "Portfolio Home", onClick: () => (window.location.href = "/") },
              ]}
            />
          )}
        </div>
      </div>

      {/* Scrollable Subject Bar */}
      {(siteSettings?.show_tech_topbar ?? true) && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-1.5">
          <div className="mx-auto flex max-w-7xl gap-2 overflow-x-auto text-[11px] font-bold uppercase tracking-wider">
            {subjectTabs.length > 0
              ? subjectTabs.map((c) => (
                  <Link
                    key={c.id}
                    href={`/lms/courses/${c.slug}`}
                    className="shrink-0 rounded-lg px-2.5 py-1 text-[var(--text-muted)] transition hover:bg-emerald-500/20 hover:text-emerald-400"
                  >
                    {c.short_nav_label}
                  </Link>
                ))
              : ["PYTHON", "NUMPY", "PANDAS", "MATPLOTLIB", "SEABORN", "SCIPY", "SCIKIT-LEARN", "ML/DL", "SOLID STATE", "QUANTUM"].map(
                  (label) => (
                    <Link
                      key={label}
                      href={`/lms?q=${encodeURIComponent(label)}`}
                      className="shrink-0 rounded-lg px-2.5 py-1 text-[var(--text-muted)] hover:text-emerald-400"
                    >
                      {label}
                    </Link>
                  )
                )}
          </div>
        </div>
      )}
    </header>
  );
}
