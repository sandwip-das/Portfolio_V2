"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Award,
  ChevronDown,
  GraduationCap,
  Heart,
  Lock,
  Menu,
  Search,
  ShoppingBag,
  Sparkles,
  X,
} from "lucide-react";
import { GlossyButton } from "@/components/ui/GlassPrimitives";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { ThreeDotMenu } from "@/components/ui/NavigationHelpers";
import { resolveLMSTitle } from "@/lib/branding";
import { apiRequest } from "@/lib/clientApi";
import type { CourseSummary, LMSSiteSettings } from "@/lib/types";
import { setAuthModalOpen, setCounts, setUser, useAppDispatch, useAppSelector } from "@/store/store";

type ActiveMenu = "courses" | "paid" | "certificates" | null;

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
  const lmsUser = user && (user.has_lms_access ?? true) ? user : null;
  const { wishlistCount, cartCount } = useAppSelector((s) => s.commerce);

  const [fetchedSettings, setFetchedSettings] = useState<LMSSiteSettings | null>(null);
  const [fetchedCourses, setFetchedCourses] = useState<CourseSummary[]>([]);
  const [activeMenu, setActiveMenu] = useState<ActiveMenu>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchValue);
  const [navToast, setNavToast] = useState("");
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const resolvedSettings = siteSettings ?? fetchedSettings;
  const resolvedCourses = courses.length > 0 ? courses : fetchedCourses;
  const academyTitle = resolveLMSTitle(resolvedSettings?.academy_name);
  const portfolioHome = resolvedSettings?.portfolio_home_url || "/";
  const profileUrl = portfolioHome === "/" ? "/profile" : `${portfolioHome.replace(/\/$/, "")}/profile`;

  useEffect(() => {
    setLocalSearch(searchValue);
  }, [searchValue]);

  useEffect(() => {
    if (!siteSettings) {
      void apiRequest<{ site_settings?: LMSSiteSettings; featured_courses?: CourseSummary[] }>(
        "/api/v1/lms/bootstrap/"
      ).then((res) => {
        if (res.ok && res.data.site_settings) {
          setFetchedSettings(res.data.site_settings);
        }
      });
    }
    if (courses.length === 0) {
      void apiRequest<CourseSummary[] | { results?: CourseSummary[] }>("/api/v1/lms/courses/").then((res) => {
        if (res.ok) {
          const list = Array.isArray(res.data) ? res.data : res.data?.results || [];
          setFetchedCourses(list);
        }
      });
    }
  }, [siteSettings, courses.length]);

  useEffect(() => {
    if (!lmsUser) {
      dispatch(setCounts({ wishlistCount: 0, cartCount: 0 }));
      return;
    }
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
  }, [lmsUser, dispatch]);

  useEffect(() => {
    if (!activeMenu) return;
    const onDocDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveMenu(null);
    };
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [activeMenu]);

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

  const handleQuickAddCart = async (course: CourseSummary) => {
    if (!lmsUser) {
      setActiveMenu(null);
      dispatch(setAuthModalOpen(true));
      return;
    }
    if (course.is_in_cart) {
      setActiveMenu(null);
      router.push("/lms/cart");
      return;
    }
    const res = await apiRequest<{ count: number; detail?: string }>("/api/v1/lms/cart/add/", {
      method: "POST",
      body: JSON.stringify({ course_id: course.id }),
    });
    if (res.ok) {
      dispatch(setCounts({ cartCount: res.data.count }));
      setFetchedCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, is_in_cart: true } : c)));
      setNavToast(`Added "${course.title}" to Cart.`);
      setTimeout(() => setNavToast(""), 3000);
    } else if (res.status === 401 || res.status === 403) {
      dispatch(setAuthModalOpen(true));
    }
  };

  const toggleMenu = (menu: Exclude<ActiveMenu, null>) => {
    setActiveMenu((prev) => (prev === menu ? null : menu));
  };

  const paidCoursesList = resolvedCourses.filter((c) => c.course_type === "paid" || c.course_type === "hybrid");
  const certCoursesList = resolvedCourses.filter((c) => c.has_certificate);
  const subjectTabs = resolvedCourses.filter((c) => c.show_in_tech_bar);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] backdrop-blur-xl">
      {navToast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-400/40 bg-slate-900/95 px-4 py-2.5 text-xs font-semibold text-emerald-300 shadow-2xl">
          {navToast}
        </div>
      )}

      <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-2 px-[22px] py-2.5 sm:px-[26px]">
        <div ref={menuContainerRef} className="relative flex items-center gap-1.5 sm:gap-2.5">
          <Link href="/lms" className="mr-1 flex items-center gap-2 font-bold text-[var(--text-heading)]">
            <GraduationCap className="h-6 w-6 text-emerald-500" />
            <span className="text-sm sm:text-base">{academyTitle}</span>
          </Link>

          <nav className="hidden items-center gap-1 lg:flex">
            {(resolvedSettings?.show_courses_dropdown ?? true) && (
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={activeMenu === "courses"}
                  onClick={() => toggleMenu("courses")}
                  className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-xs font-semibold transition ${
                    activeMenu === "courses"
                      ? "bg-emerald-600 text-white"
                      : "text-[var(--text-heading)] hover:bg-white/10"
                  }`}
                >
                  <span>Courses</span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${activeMenu === "courses" ? "rotate-180" : ""}`} />
                </button>
              </div>
            )}

            <div className="relative">
              <button
                type="button"
                aria-expanded={activeMenu === "paid"}
                onClick={() => toggleMenu("paid")}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-xs font-semibold transition ${
                  activeMenu === "paid"
                    ? "bg-orange-500 text-white"
                    : "text-[var(--text-heading)] hover:bg-white/10"
                }`}
              >
                <span>Paid Courses</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${activeMenu === "paid" ? "rotate-180" : ""}`} />
              </button>
            </div>

            <div className="relative">
              <button
                type="button"
                aria-expanded={activeMenu === "certificates"}
                onClick={() => toggleMenu("certificates")}
                className={`inline-flex min-h-[38px] items-center gap-1 rounded-xl px-3 text-xs font-semibold transition ${
                  activeMenu === "certificates"
                    ? "bg-amber-500 text-slate-950"
                    : "text-[var(--text-heading)] hover:bg-white/10"
                }`}
              >
                <span>Certificates</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${activeMenu === "certificates" ? "rotate-180" : ""}`} />
              </button>
            </div>
          </nav>

          {/* Desktop Card Dropdown Panel */}
          {activeMenu === "courses" && (
            <div className="glass-surface absolute left-0 top-full z-50 mt-2.5 grid w-[310px] gap-2.5 rounded-2xl p-3.5 shadow-2xl sm:w-[580px] sm:grid-cols-2">
              <div className="col-span-full flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Interactive Courses (Free Topics Open to All)
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">{resolvedCourses.length} available</span>
              </div>
              {resolvedCourses.length === 0 ? (
                <p className="col-span-full py-3 text-center text-xs text-[var(--text-muted)]">No courses published yet.</p>
              ) : (
                resolvedCourses.slice(0, 8).map((c) => (
                  <Link
                    key={c.id}
                    href={`/lms/courses/${c.slug}`}
                    onClick={() => setActiveMenu(null)}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 transition hover:border-emerald-400"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase text-emerald-400">{c.short_nav_label}</span>
                      <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                        {c.course_type === "free" ? "Free" : "Free Preview + Paid Tier"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-bold text-[var(--text-heading)]">{c.title}</p>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]">{c.category?.name}</p>
                  </Link>
                ))
              )}
            </div>
          )}

          {activeMenu === "paid" && (
            <div className="glass-surface absolute left-0 top-full z-50 mt-2.5 grid w-[310px] gap-2.5 rounded-2xl p-3.5 shadow-2xl sm:w-[620px] sm:grid-cols-2">
              <div className="col-span-full flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-orange-400">
                  <Sparkles className="h-3.5 w-3.5" /> Paid Courses &amp; Full Exam Access
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">Unlock full lessons, tests &amp; certificates</span>
              </div>
              {paidCoursesList.length === 0 ? (
                <p className="col-span-full py-3 text-center text-xs text-[var(--text-muted)]">
                  No paid subscription courses configured yet.
                </p>
              ) : (
                paidCoursesList.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-col justify-between space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-orange-400">
                          {c.short_nav_label}
                        </span>
                        <span className="text-xs font-extrabold text-amber-400">
                          {c.pricing.currency} {c.pricing.final_fee}
                        </span>
                      </div>
                      <Link
                        href={`/lms/courses/${c.slug}`}
                        onClick={() => setActiveMenu(null)}
                        className="mt-1.5 block text-xs font-bold text-[var(--text-heading)] hover:text-orange-400"
                      >
                        {c.title}
                      </Link>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">{c.short_description}</p>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Link href={`/lms/courses/${c.slug}`} onClick={() => setActiveMenu(null)} className="flex-1">
                        <span className="block rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-center text-[11px] font-semibold text-[var(--text-heading)] hover:border-emerald-400">
                          View Syllabus
                        </span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleQuickAddCart(c)}
                        className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-orange-500 to-pink-500 px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        <ShoppingBag className="h-3 w-3" />
                        <span>{c.is_in_cart ? "In Cart" : "Add to Cart"}</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeMenu === "certificates" && (
            <div className="glass-surface absolute left-0 top-full z-50 mt-2.5 grid w-[310px] gap-2.5 rounded-2xl p-3.5 shadow-2xl sm:w-[580px] sm:grid-cols-2">
              <div className="col-span-full flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-400">
                  <Award className="h-3.5 w-3.5" /> Official Certification Programs
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">Included with Paid Enrollment</span>
              </div>
              {certCoursesList.length === 0 ? (
                <p className="col-span-full py-3 text-center text-xs text-[var(--text-muted)]">
                  No certificate programs published yet.
                </p>
              ) : (
                certCoursesList.map((c) => (
                  <Link
                    key={c.id}
                    href={`/lms/courses/${c.slug}`}
                    onClick={() => setActiveMenu(null)}
                    className="flex flex-col justify-between space-y-2 rounded-xl border border-amber-500/25 bg-[var(--surface-subtle)] p-3 transition hover:border-amber-400"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-amber-400">
                          <Award className="h-3 w-3" /> Verified Certificate
                        </p>
                        <p className="mt-1 text-xs font-bold text-[var(--text-heading)]">{c.title}</p>
                      </div>
                      <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400/75" />
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Pass final assessment ({c.pricing.currency} {c.pricing.final_fee} paid enrollment) to earn your credential.
                    </p>
                  </Link>
                ))
              )}
            </div>
          )}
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

          {/* Wishlist & Cart ONLY appear for signed-in LMS users based on their profile */}
          {lmsUser && (resolvedSettings?.enable_wishlist ?? true) && (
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

          {lmsUser && (resolvedSettings?.enable_cart_and_promo ?? true) && (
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

          {!lmsUser ? (
            <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="min-h-[36px] px-3 py-1.5 text-xs">
              Sign In
            </GlossyButton>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-heading)] sm:inline">
                {lmsUser.first_name || lmsUser.username}
              </span>
              <ThreeDotMenu
                actions={[
                  { label: "Learner Dashboard & Progress", onClick: () => router.push("/lms/my-progress") },
                  { label: "Wishlist", onClick: () => router.push("/lms/wishlist") },
                  { label: "Course Cart", onClick: () => router.push("/lms/cart") },
                  { label: "Account Profile Settings", onClick: () => (window.location.href = profileUrl) },
                  { label: "Sign Out", onClick: () => void handleSignOut(), danger: true },
                ]}
              />
            </div>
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
        <div className="space-y-3 border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-[22px] py-3 lg:hidden">
          <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                toggleMenu("courses");
              }}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2 py-2"
            >
              <span>Courses</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                toggleMenu("paid");
              }}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2 py-2"
            >
              <span>Paid</span>
              <ChevronDown className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                toggleMenu("certificates");
              }}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2 py-2"
            >
              <span>Certs</span>
              <ChevronDown className="h-3 w-3" />
            </button>
          </div>
        </div>
      )}

      {(resolvedSettings?.show_tech_topbar ?? true) && (
        <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-[22px] py-1.5 sm:px-[26px]">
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
