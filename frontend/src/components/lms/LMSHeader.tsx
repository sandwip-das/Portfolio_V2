"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  Bookmark,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Heart,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  Play,
  Search,
  Settings,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { GlossyButton } from "@/components/ui/GlassPrimitives";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { resolveLMSTitle, resolvePortalLandingPath } from "@/lib/branding";
import { apiRequest } from "@/lib/clientApi";
import type { CourseSummary, LMSSiteSettings } from "@/lib/types";
import { setAuthModalOpen, setCounts, setUser, useAppDispatch, useAppSelector } from "@/store/store";

type ActiveMenu = "courses" | "paid" | "certificates" | null;

interface DrawerCourseSummary {
  course_title: string;
  course_slug: string;
  access_tier: string;
  completion_percentage: string;
}

export function LMSHeader({
  siteSettings = null,
  courses = [],
  onSearchChange,
  onResetFilters,
  searchValue = "",
}: {
  siteSettings?: LMSSiteSettings | null;
  courses?: CourseSummary[];
  onSearchChange?: (q: string) => void;
  onResetFilters?: () => void;
  searchValue?: string;
}) {
  const pathname = usePathname() || "";
  const isCourseWorkspace = pathname.startsWith("/lms/courses/");
  const router = useRouter();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const lmsUser = user && (user.has_lms_access ?? true) ? user : null;
  const { wishlistCount, cartCount } = useAppSelector((s) => s.commerce);

  const [fetchedSettings, setFetchedSettings] = useState<LMSSiteSettings | null>(null);
  const [fetchedCourses, setFetchedCourses] = useState<CourseSummary[]>([]);
  const [activeMenu, setActiveMenu] = useState<ActiveMenu>(null);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [drawerCourse, setDrawerCourse] = useState<DrawerCourseSummary | null>(null);
  const [drawerTier, setDrawerTier] = useState<"Free" | "Paid">("Free");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState(searchValue);
  const [navToast, setNavToast] = useState("");
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const resolvedSettings = siteSettings ?? fetchedSettings;
  const resolvedCourses = courses.length > 0 ? courses : fetchedCourses;
  const academyTitle = resolveLMSTitle(resolvedSettings?.academy_name);

  useEffect(() => {
    setLocalSearch(searchValue);
  }, [searchValue]);

  useEffect(() => {
    if (!siteSettings) {
      void apiRequest<{ site_settings?: LMSSiteSettings }>("/api/v1/lms/bootstrap/").then((res) => {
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
      setDrawerCourse(null);
      setDrawerTier("Free");
      return;
    }
    void Promise.all([
      apiRequest<{ items?: unknown[] }>("/api/v1/lms/wishlist/"),
      apiRequest<{ count?: number }>("/api/v1/lms/cart/"),
      apiRequest<{ courses?: DrawerCourseSummary[] }>("/api/v1/lms/my-progress/"),
    ]).then(([wRes, cRes, pRes]) => {
      dispatch(
        setCounts({
          wishlistCount: wRes.ok ? (wRes.data.items || []).length : undefined,
          cartCount: cRes.ok ? cRes.data.count ?? 0 : undefined,
        })
      );
      if (pRes.ok && pRes.data.courses?.length) {
        setDrawerCourse(pRes.data.courses[0]);
        setDrawerTier(pRes.data.courses.some((c) => c.access_tier === "paid") ? "Paid" : "Free");
      }
    });
  }, [lmsUser, dispatch]);

  useEffect(() => {
    if (!activeMenu && !profileDrawerOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (activeMenu && menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveMenu(null);
        setProfileDrawerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [activeMenu, profileDrawerOpen]);

  const handleSignOut = async () => {
    await apiRequest("/api/v1/auth/logout/", { method: "POST" });
    setProfileDrawerOpen(false);
    dispatch(setUser(null));
    dispatch(setCounts({ wishlistCount: 0, cartCount: 0 }));
    window.location.assign(resolvePortalLandingPath("lms"));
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
  const displayName = lmsUser
    ? `${lmsUser.first_name || ""} ${lmsUser.last_name || ""}`.trim() || lmsUser.username
    : "";
  const completionPct = Math.min(100, Math.max(0, Number(drawerCourse?.completion_percentage || 0)));

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] backdrop-blur-xl">
        {navToast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-500/40 bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-emerald)] shadow-2xl">
            {navToast}
          </div>
        )}

        <div
          className={
            isCourseWorkspace
              ? "flex w-full items-center justify-between gap-2 px-0 py-2.5"
              : "mx-auto flex w-full max-w-[1680px] items-center justify-between gap-2 px-[47px] py-3 sm:px-[63px] lg:px-[79px]"
          }
        >
          <div ref={menuContainerRef} className="relative flex items-center gap-2 sm:gap-3">
            <Link
              href="/lms"
              onClick={() => {
                setActiveMenu(null);
                onResetFilters?.();
              }}
              className="mr-2 flex items-center gap-2 font-bold text-[var(--text-heading)]"
            >
              <GraduationCap className="h-7 w-7 text-emerald-500" />
              <span className="text-base sm:text-lg">{academyTitle}</span>
            </Link>

            <nav className="hidden items-center gap-1.5 lg:flex">
              {(resolvedSettings?.show_courses_dropdown ?? true) && (
                <button
                  type="button"
                  aria-expanded={activeMenu === "courses"}
                  onClick={() => toggleMenu("courses")}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition ${
                    activeMenu === "courses"
                      ? "bg-[#04AA6D] text-white"
                      : "text-[var(--text-heading)] hover:bg-[var(--surface-subtle)]"
                  }`}
                >
                  <span>Courses</span>
                  <ChevronDown className={`h-4 w-4 transition-transform ${activeMenu === "courses" ? "rotate-180" : ""}`} />
                </button>
              )}

              <button
                type="button"
                aria-expanded={activeMenu === "paid"}
                onClick={() => toggleMenu("paid")}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition ${
                  activeMenu === "paid"
                    ? "bg-orange-500 text-white"
                    : "text-[var(--text-heading)] hover:bg-[var(--surface-subtle)]"
                }`}
              >
                <span>Paid Courses</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${activeMenu === "paid" ? "rotate-180" : ""}`} />
              </button>

              <button
                type="button"
                aria-expanded={activeMenu === "certificates"}
                onClick={() => toggleMenu("certificates")}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition ${
                  activeMenu === "certificates"
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-[var(--text-heading)] hover:bg-[var(--surface-subtle)]"
                }`}
              >
                <span>Certificates</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${activeMenu === "certificates" ? "rotate-180" : ""}`} />
              </button>
            </nav>

            {/* Courses Card Dropdown */}
            {activeMenu === "courses" && (
              <div className="glass-surface absolute left-0 top-full z-50 mt-2.5 grid max-h-[70vh] w-[calc(100vw-4rem)] max-w-[580px] gap-2.5 overflow-y-auto rounded-2xl p-4 shadow-2xl sm:grid-cols-2">
                <div className="col-span-full flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-emerald)]">
                    Open Curriculum (Free Topics Available)
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">{resolvedCourses.length} courses</span>
                </div>
                {resolvedCourses.length === 0 ? (
                  <p className="col-span-full py-3 text-center text-xs text-[var(--text-muted)]">No courses published yet.</p>
                ) : (
                  resolvedCourses.slice(0, 8).map((c) => (
                    <Link
                      key={c.id}
                      href={`/lms/courses/${c.slug}`}
                      onClick={() => setActiveMenu(null)}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 transition hover:border-emerald-500"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-[var(--accent-emerald)]">{c.short_nav_label}</span>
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

            {/* Paid Courses Card Dropdown */}
            {activeMenu === "paid" && (
              <div className="glass-surface absolute left-0 top-full z-50 mt-2.5 grid max-h-[70vh] w-[calc(100vw-4rem)] max-w-[620px] gap-2.5 overflow-y-auto rounded-2xl p-4 shadow-2xl sm:grid-cols-2">
                <div className="col-span-full flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--accent-orange)]">
                    <Sparkles className="h-3.5 w-3.5" /> Paid Courses &amp; Full Assessments
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">Unlock full modules, exams &amp; certificates</span>
                </div>
                {paidCoursesList.length === 0 ? (
                  <p className="col-span-full py-3 text-center text-xs text-[var(--text-muted)]">
                    No paid courses configured yet.
                  </p>
                ) : (
                  paidCoursesList.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-col justify-between space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-orange-500/15 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-orange)]">
                            {c.short_nav_label}
                          </span>
                          <span className="text-xs font-extrabold text-[var(--accent-indigo)]">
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

            {/* Certificates Card Dropdown */}
            {activeMenu === "certificates" && (
              <div className="glass-surface absolute left-0 top-full z-50 mt-2.5 grid max-h-[70vh] w-[calc(100vw-4rem)] max-w-[580px] gap-2.5 overflow-y-auto rounded-2xl p-4 shadow-2xl sm:grid-cols-2">
                <div className="col-span-full flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-400">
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
                      className="flex flex-col justify-between space-y-2 rounded-xl border border-indigo-500/25 bg-[var(--surface-subtle)] p-3 transition hover:border-indigo-400"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-indigo-400">
                            <Award className="h-3 w-3" /> Verified Certificate
                          </p>
                          <p className="mt-1 text-xs font-bold text-[var(--text-heading)]">{c.title}</p>
                        </div>
                        <Lock className="h-3.5 w-3.5 shrink-0 text-indigo-400/75" />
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

          <div className="flex items-center gap-2 sm:gap-2.5">
            <form onSubmit={handleSearchSubmit} className="relative hidden md:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={onSearchChange ? searchValue : localSearch}
                onChange={(e) => {
                  setLocalSearch(e.target.value);
                  if (onSearchChange) onSearchChange(e.target.value);
                }}
                placeholder={resolvedSettings?.search_placeholder || "Search courses..."}
                className="glossy-field h-9 w-44 rounded-lg pl-9 pr-3 text-sm lg:w-56"
              />
            </form>

            {/* Wishlist & Cart ONLY visible when LMS user is signed in */}
            {lmsUser && (resolvedSettings?.enable_wishlist ?? true) && (
              <Link
                href="/lms/wishlist"
                aria-label="Wishlist"
                className="relative hidden h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-sm font-semibold hover:border-pink-400 sm:flex"
              >
                <Heart className="h-4 w-4 text-pink-500" />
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
                className="relative hidden h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-sm font-semibold hover:border-orange-400 sm:flex"
              >
                <ShoppingBag className="h-4 w-4 text-orange-400" />
                {cartCount > 0 && (
                  <span className="rounded-full bg-orange-600 px-1.5 text-[10px] font-bold text-white">
                    {cartCount}
                  </span>
                )}
              </Link>
            )}

            {(resolvedSettings?.allow_theme_toggle ?? true) && <ThemeToggle scope="lms" />}

            {/* Right-aligned Circular Avatar + Arrow button opening Profile Slider */}
            {!lmsUser ? (
              <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="min-h-[40px] px-4 py-1.5 text-sm">
                Sign In
              </GlossyButton>
            ) : (
              <button
                type="button"
                aria-label="Open learner profile drawer"
                aria-expanded={profileDrawerOpen}
                onClick={() => setProfileDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 pr-2.5 transition hover:border-emerald-400"
              >
                {lmsUser.profile?.profile_picture ? (
                  <img
                    src={lmsUser.profile.profile_picture}
                    alt={displayName}
                    className="h-8 w-8 rounded-full object-cover ring-2 ring-emerald-500/40"
                  />
                ) : (
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#04AA6D] to-teal-600 text-sm font-bold text-white">
                    {displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <ChevronDown className="h-4 w-4 text-[var(--text-heading)]" />
              </button>
            )}

            <button
              type="button"
              aria-label="Toggle LMS menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div
            className={`space-y-3 border-t border-[var(--border-subtle)] bg-[var(--surface-card)] py-3 lg:hidden ${
              isCourseWorkspace ? "px-0" : "px-[47px] sm:px-[63px]"
            }`}
          >
            <form
              onSubmit={(e) => {
                setMobileMenuOpen(false);
                handleSearchSubmit(e);
              }}
              className="relative md:hidden"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={onSearchChange ? searchValue : localSearch}
                onChange={(e) => {
                  setLocalSearch(e.target.value);
                  if (onSearchChange) onSearchChange(e.target.value);
                }}
                placeholder={resolvedSettings?.search_placeholder || "Search courses..."}
                className="glossy-field h-9 w-full rounded-lg pl-9 pr-3 text-sm"
              />
            </form>
            <div className="grid grid-cols-3 gap-2 text-sm font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  toggleMenu("courses");
                }}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2 py-2"
              >
                <span>Courses</span>
                <ChevronDown className="h-3.5 w-3.5" />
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
                <ChevronDown className="h-3.5 w-3.5" />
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
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </div>
            {lmsUser && (
              <div className="grid grid-cols-2 gap-2 text-xs font-semibold sm:hidden">
                <Link
                  href="/lms/wishlist"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] py-2"
                >
                  <Heart className="h-3.5 w-3.5 text-pink-500" /> Wishlist ({wishlistCount})
                </Link>
                <Link
                  href="/lms/cart"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] py-2"
                >
                  <ShoppingBag className="h-3.5 w-3.5 text-orange-500" /> Cart ({cartCount})
                </Link>
              </div>
            )}
          </div>
        )}

        {(resolvedSettings?.show_tech_topbar ?? true) && (
          <div
            className={
              isCourseWorkspace
                ? "border-t border-white/10 bg-[#282A35] px-0"
                : "border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-[47px] py-1.5 sm:px-[63px] lg:px-[79px]"
            }
          >
            <div
              className={
                isCourseWorkspace
                  ? "flex w-full items-stretch gap-0 overflow-x-auto text-xs font-semibold uppercase tracking-wide"
                  : "mx-auto flex w-full max-w-[1680px] gap-2 overflow-x-auto text-xs font-bold uppercase tracking-wider"
              }
            >
              {subjectTabs.length > 0
                ? subjectTabs.map((c) => {
                    const isActive = pathname === `/lms/courses/${c.slug}` || pathname.startsWith(`/lms/courses/${c.slug}/`);
                    return (
                      <Link
                        key={c.id}
                        href={`/lms/courses/${c.slug}`}
                        className={
                          isCourseWorkspace
                            ? `shrink-0 px-3.5 py-2.5 whitespace-nowrap transition ${
                                isActive ? "bg-[#04AA6D] text-white" : "text-[#f1f1f1] hover:bg-black/40 hover:text-white"
                              }`
                            : "shrink-0 rounded-lg px-2.5 py-1 text-[var(--text-muted)] transition hover:bg-emerald-500/20 hover:text-emerald-400"
                        }
                      >
                        {c.short_nav_label}
                      </Link>
                    );
                  })
                : ["PYTHON", "NUMPY", "PANDAS", "MATPLOTLIB", "SEABORN", "SCIPY", "SCIKIT-LEARN", "ML/DL", "SOLID STATE", "QUANTUM"].map(
                    (label) => (
                      <Link
                        key={label}
                        href={`/lms?q=${encodeURIComponent(label)}`}
                        className={
                          isCourseWorkspace
                            ? "shrink-0 px-3.5 py-2.5 whitespace-nowrap text-[#f1f1f1] transition hover:bg-black/40 hover:text-white"
                            : "shrink-0 rounded-lg px-2.5 py-1 text-[var(--text-muted)] hover:text-emerald-400"
                        }
                      >
                        {label}
                      </Link>
                    )
                  )}
            </div>
          </div>
        )}
      </header>

      {/* Slide-Over Learner Profile Drawer (matches Uploaded Screenshot #1, Zero XP/League) */}
      {profileDrawerOpen && lmsUser && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setProfileDrawerOpen(false)}
            aria-hidden="true"
          />

          <aside
            role="dialog"
            aria-label="Learner profile menu"
            className="relative z-10 flex h-full w-full max-w-[350px] flex-col overflow-y-auto border-l border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-heading)] shadow-2xl"
          >
            {/* Top Header */}
            <div className="space-y-3 p-5 pb-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  {lmsUser.profile?.profile_picture ? (
                    <img
                      src={lmsUser.profile.profile_picture}
                      alt={displayName}
                      className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-emerald-500/40"
                    />
                  ) : (
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#04AA6D] to-teal-600 text-base font-extrabold text-white">
                      {displayName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-lg font-extrabold leading-tight text-[var(--text-heading)]">
                      {displayName}
                    </p>
                    <Link
                      href="/profile"
                      onClick={() => setProfileDrawerOpen(false)}
                      className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)] hover:text-[#04AA6D]"
                    >
                      <span>Edit profile</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                      drawerTier === "Paid"
                        ? "bg-indigo-500/15 text-indigo-400"
                        : "bg-emerald-500/15 text-[#04AA6D]"
                    }`}
                  >
                    {drawerTier}
                  </span>
                  <button
                    type="button"
                    aria-label="Close profile menu"
                    onClick={() => setProfileDrawerOpen(false)}
                    className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-white/10 hover:text-[var(--text-heading)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Active Course Progress & Resume Card */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-4 space-y-3">
                {drawerCourse ? (
                  <>
                    <p className="text-sm font-bold text-[var(--text-heading)]">
                      {drawerCourse.course_title}
                    </p>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-[var(--text-muted)]">
                        {Math.round(completionPct)}% Completed
                      </p>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-subtle)]">
                        <div
                          className="h-full rounded-full bg-[#04AA6D] transition-all duration-300"
                          style={{ width: `${Math.max(completionPct, 2)}%` }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-xs">
                      <span className="text-[var(--text-muted)]">
                        Tier: <strong className="uppercase text-[var(--text-heading)]">{drawerCourse.access_tier}</strong>
                      </span>
                      <Link
                        href={`/lms/courses/${drawerCourse.course_slug}`}
                        onClick={() => setProfileDrawerOpen(false)}
                        className="inline-flex items-center gap-1 font-bold text-[#04AA6D] hover:underline"
                      >
                        <span>Resume</span>
                        <Play className="h-3 w-3 fill-current" />
                      </Link>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2 text-xs">
                    <p className="font-bold text-[var(--text-heading)]">Start Your First Course</p>
                    <p className="text-[var(--text-muted)]">Track completion percentage and resume topics anytime.</p>
                    <Link
                      href="/lms"
                      onClick={() => setProfileDrawerOpen(false)}
                      className="inline-flex items-center gap-1 font-bold text-[#04AA6D] hover:underline"
                    >
                      <span>Browse Courses</span>
                      <Play className="h-3 w-3 fill-current" />
                    </Link>
                  </div>
                )}
              </div>
            </div>

            {/* Clean Navigation Items */}
            <nav className="flex-1 divide-y divide-[var(--border-subtle)]/40 text-sm font-medium">
              <div className="py-1">
                <Link
                  href="/lms/my-progress"
                  onClick={() => setProfileDrawerOpen(false)}
                  className="flex items-center gap-3 px-5 py-3 text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <LayoutGrid className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Dashboard</span>
                </Link>
                <Link
                  href="/lms/my-progress#progress"
                  onClick={() => setProfileDrawerOpen(false)}
                  className="flex items-center gap-3 px-5 py-3 text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <TrendingUp className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>My Progress</span>
                </Link>
                <Link
                  href="/lms/wishlist"
                  onClick={() => setProfileDrawerOpen(false)}
                  className="flex items-center justify-between px-5 py-3 text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <span className="flex items-center gap-3">
                    <Heart className="h-4 w-4 text-[var(--text-muted)]" />
                    <span>Wishlist</span>
                  </span>
                  {wishlistCount > 0 && (
                    <span className="rounded-full bg-pink-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      {wishlistCount}
                    </span>
                  )}
                </Link>
                <Link
                  href="/lms/my-progress#bookmarks"
                  onClick={() => setProfileDrawerOpen(false)}
                  className="flex items-center gap-3 px-5 py-3 text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <Bookmark className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Bookmarks</span>
                </Link>
                <Link
                  href="/lms/my-progress#certificates"
                  onClick={() => setProfileDrawerOpen(false)}
                  className="flex items-center gap-3 px-5 py-3 text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <Award className="h-4 w-4 text-[var(--text-muted)]" />
                  <span>Certificates</span>
                </Link>
              </div>

              <div className="py-1">
                <Link
                  href="/lms/cart"
                  onClick={() => setProfileDrawerOpen(false)}
                  className="flex items-center justify-between px-5 py-3 text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <span className="flex items-center gap-3">
                    <Settings className="h-4 w-4 text-[var(--text-muted)]" />
                    <span>Billing &amp; Cart</span>
                  </span>
                  {cartCount > 0 && (
                    <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[11px] font-bold text-white">
                      {cartCount}
                    </span>
                  )}
                </Link>
              </div>
            </nav>

            {/* Bottom Log out action */}
            <div className="border-t border-[var(--border-subtle)] p-2">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold text-rose-500 transition hover:bg-rose-500/10"
              >
                <LogOut className="h-4 w-4" />
                <span>Log out</span>
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
