"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  GraduationCap,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  Terminal,
  X,
} from "lucide-react";
import { GlossyButton } from "@/components/ui/GlassPrimitives";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ThreeDotMenu } from "@/components/ui/NavigationHelpers";
import { resolveLMSTitle } from "@/lib/branding";
import { apiRequest } from "@/lib/clientApi";
import type { CourseSummary, LMSSiteSettings } from "@/lib/types";
import { setAuthModalOpen, setCounts, setUser, useAppDispatch, useAppSelector } from "@/store/store";

export function LMSHeader({
  siteSettings = null,
  courses = [],
  onSearchChange,
  searchValue = "",
}: {
  siteSettings?: LMSSiteSettings | null;
  courses?: CourseSummary[];
  onSearchChange?: (q: string) => void;
  searchValue?: string;
}) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const { wishlistCount, cartCount } = useAppSelector((s) => s.commerce);

  const [fetchedSettings, setFetchedSettings] = useState<LMSSiteSettings | null>(null);
  const [fetchedCourses, setFetchedCourses] = useState<CourseSummary[]>([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchValue);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const resolvedSettings = siteSettings ?? fetchedSettings;
  const resolvedCourses = courses.length > 0 ? courses : fetchedCourses;
  const academyTitle = resolveLMSTitle(resolvedSettings?.academy_name);
  const portfolioHome = resolvedSettings?.portfolio_home_url || "/";
  const profileUrl = portfolioHome === "/" ? "/profile" : `${portfolioHome.replace(/\/$/, "")}/profile`;

  useEffect(() => {
    setLocalSearch(searchValue);
  }, [searchValue]);

  useEffect(() => {
    if (siteSettings && courses.length > 0) return;
    void apiRequest<{ site_settings?: LMSSiteSettings; featured_courses?: CourseSummary[] }>(
      "/api/v1/lms/bootstrap/"
    ).then((res) => {
      if (res.ok) {
        if (!siteSettings && res.data.site_settings) setFetchedSettings(res.data.site_settings);
        if (courses.length === 0 && res.data.featured_courses) setFetchedCourses(res.data.featured_courses);
      }
    });
  }, [siteSettings, courses.length]);

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      apiRequest<{ items?: unknown[] }>("/api/v1/lms/wishlist/"),
      apiRequest<{ count?: number }>("/api/v1/lms/cart/"),
    ]).then(([wRes, cRes]) => {
      dispatch(
        setCounts({
          wishlistCount: wRes.ok ? (wRes.data.items || []).length : undefined,
          cartCount: cRes.ok ? cRes.data.count ?? 0 : undefined,
        })
      );
    });
  }, [user, dispatch]);

  useEffect(() => {
    if (!dropdownOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [dropdownOpen]);

  const handleSignOut = async () => {
    await apiRequest("/api/v1/auth/logout/", { method: "POST" });
    dispatch(setUser(null));
    dispatch(setCounts({ wishlistCount: 0, cartCount: 0 }));
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchChange) {
      onSearchChange(localSearch);
    } else {
      router.push(`/lms?q=${encodeURIComponent(localSearch.trim())}`);
    }
  };

  const subjectTabs = resolvedCourses.filter((c) => c.show_in_tech_bar);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] backdrop-blur-xl">
      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href="/lms" className="flex items-center gap-2 font-bold text-[var(--text-heading)]">
            <GraduationCap className="h-6 w-6 text-emerald-500" />
            <span className="text-sm sm:text-base">{academyTitle}</span>
          </Link>

          {(resolvedSettings?.show_courses_dropdown ?? true) && (
            <div ref={dropdownRef} className="relative">
              <button
                type="button"
                aria-expanded={dropdownOpen}
                onClick={() => setDropdownOpen((v) => !v)}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[var(--text-heading)] hover:bg-white/10"
              >
                <span>Courses</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {dropdownOpen && (
                <div className="glass-surface absolute left-0 z-50 mt-2 grid w-[290px] gap-2 rounded-2xl p-3 shadow-2xl sm:w-[520px] sm:grid-cols-2">
                  {resolvedCourses.length === 0 ? (
                    <p className="col-span-full py-2 text-center text-xs text-[var(--text-muted)]">
                      No courses published yet.
                    </p>
                  ) : (
                    resolvedCourses.slice(0, 8).map((c) => (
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
                    ))
                  )}
                </div>
              )}
            </div>
          )}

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

        <div className="flex items-center gap-1.5 sm:gap-2">
          <form onSubmit={handleSearchSubmit} className="relative hidden md:block">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              value={onSearchChange ? searchValue : localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                if (onSearchChange) onSearchChange(e.target.value);
              }}
              placeholder={resolvedSettings?.search_placeholder || "Search courses..."}
              className="glossy-field h-9 w-40 rounded-xl pl-8 pr-3 text-xs lg:w-52"
            />
          </form>

          {(resolvedSettings?.enable_wishlist ?? true) && (
            <Link
              href="/lms/wishlist"
              aria-label="Wishlist"
              className="relative flex h-9 min-w-[38px] items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-semibold hover:border-pink-400"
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

          {(resolvedSettings?.enable_cart_and_promo ?? true) && (
            <Link
              href="/lms/cart"
              aria-label="Course Cart"
              className="relative flex h-9 min-w-[38px] items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-semibold hover:border-orange-400"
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

          {(resolvedSettings?.allow_theme_toggle ?? true) && <ThemeToggle scope="lms" />}

          <a href={portfolioHome} className="hidden xl:inline-flex">
            <GlossyButton variant="secondary" className="min-h-[36px] px-2.5 py-1.5 text-xs">
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{resolvedSettings?.back_to_portfolio_label || "Portfolio"}</span>
            </GlossyButton>
          </a>

          {!user ? (
            <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="min-h-[36px] px-3 py-1.5 text-xs">
              Sign In
            </GlossyButton>
          ) : (
            <ThreeDotMenu
              actions={[
                { label: "My Progress", onClick: () => router.push("/lms/my-progress") },
                { label: "Wishlist", onClick: () => router.push("/lms/wishlist") },
                { label: "Course Cart", onClick: () => router.push("/lms/cart") },
                { label: "Python Playground", onClick: () => router.push("/lms/playground") },
                { label: "My Profile", onClick: () => (window.location.href = profileUrl) },
                { label: "Portfolio Home", onClick: () => (window.location.href = portfolioHome) },
                { label: "Sign Out", onClick: () => void handleSignOut(), danger: true },
              ]}
            />
          )}

          <button
            type="button"
            aria-label="Toggle LMS menu"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--border-subtle)] lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-3 lg:hidden">
          <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <Link href="/lms" onClick={() => setMobileMenuOpen(false)} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2">
              All Courses
            </Link>
            <Link href="/lms?course_type=paid" onClick={() => setMobileMenuOpen(false)} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2">
              Paid Courses
            </Link>
            <Link href="/lms/playground" onClick={() => setMobileMenuOpen(false)} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2">
              Python Playground
            </Link>
            <Link href="/lms/my-progress" onClick={() => setMobileMenuOpen(false)} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2">
              My Progress
            </Link>
            <Link href="/lms/my-progress#certificates" onClick={() => setMobileMenuOpen(false)} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2">
              Certificates
            </Link>
            <a href={portfolioHome} className="rounded-xl border border-[var(--border-subtle)] px-3 py-2">
              Portfolio Home
            </a>
          </div>
        </div>
      )}

      {(resolvedSettings?.show_tech_topbar ?? true) && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 sm:px-4">
          <div className="mx-auto flex w-full max-w-[1440px] gap-2 overflow-x-auto text-[11px] font-bold uppercase tracking-wider">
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
