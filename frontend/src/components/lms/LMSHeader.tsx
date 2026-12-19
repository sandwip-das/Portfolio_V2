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
  const router = useRouter();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const lmsUser = user && (user.has_lms_access ?? true) ? user : null;
  const { wishlistCount, cartCount } = useAppSelector((s) => s.commerce);

  const [fetchedSettings, setFetchedSettings] = useState<LMSSiteSettings | null>(null);
  const [fetchedCourses, setFetchedCourses] = useState<CourseSummary[]>([]);
  const [pinnedMenu, setPinnedMenu] = useState<ActiveMenu>(null);
  const [hoveredMenu, setHoveredMenu] = useState<ActiveMenu>(null);
  const activeMenu = pinnedMenu ?? hoveredMenu;
  const setActiveMenu = (next: ActiveMenu) => {
    setPinnedMenu(next);
    setHoveredMenu(null);
  };
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string>("");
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
    const cleanPath = pathname.replace(/\/+$/, "");
    const match = resolvedCourses.find(
      (c) => cleanPath === `/lms/courses/${c.slug}` || cleanPath.startsWith(`/lms/courses/${c.slug}/`)
    );
    setSelectedSlug(match ? match.slug : "");
  }, [pathname, resolvedCourses]);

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
    setHoveredMenu(null);
    setPinnedMenu((prev) => (prev === menu ? null : menu));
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
      <header
        ref={menuContainerRef}
        onMouseLeave={() => setHoveredMenu(null)}
        className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]"
      >
        {navToast && (
          <div className="fixed bottom-5 right-5 z-50 border border-[var(--lms-primary)] bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold text-[var(--lms-primary)] shadow-2xl">
            {navToast}
          </div>
        )}

        <div className="relative flex w-full items-center justify-between gap-2 px-3 py-2.5 sm:px-5 lg:px-6">
          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/lms"
              onClick={() => {
                setActiveMenu(null);
                onResetFilters?.();
              }}
              className="mr-1 flex shrink-0 items-center gap-2 font-bold text-[var(--text-heading)]"
            >
              <GraduationCap className="h-7 w-7 text-[var(--lms-primary)]" />
              <span className="text-base font-extrabold tracking-tight sm:text-lg">{academyTitle}</span>
            </Link>

            <nav className="hidden items-center gap-1 lg:flex">
              {(resolvedSettings?.show_courses_dropdown ?? true) && (
                <button
                  type="button"
                  aria-expanded={activeMenu === "courses"}
                  onMouseEnter={() => {
                    if (!pinnedMenu) setHoveredMenu("courses");
                  }}
                  onClick={() => toggleMenu("courses")}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 font-mono text-xs font-semibold uppercase tracking-wider transition ${
                    activeMenu === "courses"
                      ? "bg-[var(--lms-primary)] text-[var(--lms-primary-fg)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-heading)]"
                  }`}
                >
                  <span>Courses</span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${activeMenu === "courses" ? "rotate-180" : ""}`} />
                </button>
              )}

              <button
                type="button"
                aria-expanded={activeMenu === "paid"}
                onMouseEnter={() => {
                  if (!pinnedMenu) setHoveredMenu("paid");
                }}
                onClick={() => toggleMenu("paid")}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 font-mono text-xs font-semibold uppercase tracking-wider transition ${
                  activeMenu === "paid"
                    ? "bg-[var(--lms-crimson)] text-white"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-heading)]"
                }`}
              >
                <span>Paid Courses</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${activeMenu === "paid" ? "rotate-180" : ""}`} />
              </button>

              <button
                type="button"
                aria-expanded={activeMenu === "certificates"}
                onMouseEnter={() => {
                  if (!pinnedMenu) setHoveredMenu("certificates");
                }}
                onClick={() => toggleMenu("certificates")}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-md px-3 font-mono text-xs font-semibold uppercase tracking-wider transition ${
                  activeMenu === "certificates"
                    ? "bg-[var(--lms-sky)] text-[var(--lms-primary-fg)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-heading)]"
                }`}
              >
                <span>Certificates</span>
                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${activeMenu === "certificates" ? "rotate-180" : ""}`} />
              </button>
            </nav>
          </div>

          {/* Search box shifted cleanly left of the right utility cluster */}
          <form onSubmit={handleSearchSubmit} className="relative mx-auto hidden max-w-[260px] flex-1 md:block lg:ml-4 lg:mr-auto lg:max-w-[300px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={onSearchChange ? searchValue : localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                if (onSearchChange) onSearchChange(e.target.value);
              }}
              placeholder={resolvedSettings?.search_placeholder || "Search courses..."}
              className="glossy-field h-9 w-full rounded-md pl-9 pr-3 text-sm"
            />
          </form>

          <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
            {/* Wishlist & Cart ONLY visible when LMS user is signed in; hovering reveals name */}
            {lmsUser && (resolvedSettings?.enable_wishlist ?? true) && (
              <Link
                href="/lms/wishlist"
                aria-label="Wishlist"
                title="Wishlist"
                className="group relative hidden h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-xs font-semibold text-[var(--text-heading)] transition hover:border-[var(--lms-crimson)] sm:inline-flex"
              >
                <Heart className="h-4 w-4 shrink-0 text-[var(--lms-crimson)]" />
                <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 group-hover:max-w-[60px] group-hover:opacity-100">
                  Wishlist
                </span>
                {wishlistCount > 0 && (
                  <span className="rounded-sm bg-[var(--lms-crimson)] px-1.5 text-[10px] font-bold text-white">
                    {wishlistCount}
                  </span>
                )}
              </Link>
            )}

            {lmsUser && (resolvedSettings?.enable_cart_and_promo ?? true) && (
              <Link
                href="/lms/cart"
                aria-label="Cart"
                title="Cart"
                className="group relative hidden h-9 items-center justify-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-xs font-semibold text-[var(--text-heading)] transition hover:border-[var(--lms-primary)] sm:inline-flex"
              >
                <ShoppingBag className="h-4 w-4 shrink-0 text-[var(--lms-primary)]" />
                <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 group-hover:max-w-[44px] group-hover:opacity-100">
                  Cart
                </span>
                {cartCount > 0 && (
                  <span className="rounded-sm bg-[var(--lms-primary)] px-1.5 text-[10px] font-bold text-[var(--lms-primary-fg)]">
                    {cartCount}
                  </span>
                )}
              </Link>
            )}

            {(resolvedSettings?.allow_theme_toggle ?? true) && <ThemeToggle scope="lms" />}

            {/* Right-aligned Oval/Circular Avatar + Right Arrow button opening Profile Slider */}
            {!lmsUser ? (
              <button
                type="button"
                onClick={() => dispatch(setAuthModalOpen(true))}
                className="lws-btn-chamfer inline-flex min-h-[38px] items-center px-5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider"
              >
                Sign In
              </button>
            ) : (
              <button
                type="button"
                aria-label="Open learner profile drawer"
                aria-expanded={profileDrawerOpen}
                onClick={() => setProfileDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 pr-2.5 transition hover:border-[var(--lms-primary)]"
              >
                {lmsUser.profile?.profile_picture ? (
                  <img
                    src={lmsUser.profile.profile_picture}
                    alt={displayName}
                    className="h-8 w-9 rounded-full object-cover ring-2 ring-[var(--lms-primary)]/40"
                  />
                ) : (
                  <span className="flex h-8 w-9 items-center justify-center rounded-full bg-[var(--lms-primary)] text-xs font-bold text-[var(--lms-primary-fg)]">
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
              className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Full-Width Dropdown Panel Directly Below Navbar Row (Never Scrambles Header Row) */}
        {activeMenu && (
          <div className="absolute left-0 right-0 top-full z-50 border-b border-t border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl">
            <div className="mx-auto max-h-[70vh] w-full max-w-[1360px] overflow-y-auto px-4 py-4 sm:px-6">
              {activeMenu === "courses" && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="col-span-full flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--lms-primary)]">
                      Open Curriculum (Free Reading Lessons)
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveMenu(null)}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                    >
                      <span>Close</span>
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {resolvedCourses.length === 0 ? (
                    <p className="col-span-full py-3 text-center text-xs text-[var(--text-muted)]">No courses published yet.</p>
                  ) : (
                    resolvedCourses.slice(0, 8).map((c) => (
                      <Link
                        key={c.id}
                        href={`/lms/courses/${c.slug}`}
                        onClick={() => setActiveMenu(null)}
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 transition hover:border-[var(--lms-primary)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase text-[var(--lms-primary)]">{c.short_nav_label}</span>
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
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="col-span-full flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[var(--lms-crimson)]">
                      <Sparkles className="h-3.5 w-3.5" /> Paid Courses &amp; Full Assessments
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveMenu(null)}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                    >
                      <span>Close</span>
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {paidCoursesList.length === 0 ? (
                    <p className="col-span-full py-3 text-center text-xs text-[var(--text-muted)]">
                      No paid courses configured yet.
                    </p>
                  ) : (
                    paidCoursesList.map((c) => (
                      <div
                        key={c.id}
                        className="flex flex-col justify-between space-y-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="border border-[var(--lms-crimson)]/35 bg-[var(--lms-crimson)]/10 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--lms-crimson)]">
                              {c.short_nav_label}
                            </span>
                            <span className="font-mono text-xs font-extrabold text-[var(--lms-primary)]">
                              {c.pricing.currency} {c.pricing.final_fee}
                            </span>
                          </div>
                          <Link
                            href={`/lms/courses/${c.slug}`}
                            onClick={() => setActiveMenu(null)}
                            className="mt-1.5 block text-xs font-bold text-[var(--text-heading)] hover:text-[var(--lms-primary)]"
                          >
                            {c.title}
                          </Link>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">{c.short_description}</p>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <Link href={`/lms/courses/${c.slug}`} onClick={() => setActiveMenu(null)} className="flex-1">
                            <span className="block rounded border border-[var(--border-subtle)] px-2.5 py-1.5 text-center font-mono text-[11px] font-semibold text-[var(--text-heading)] hover:border-[var(--lms-primary)] hover:text-[var(--lms-primary)]">
                              View Syllabus
                            </span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => void handleQuickAddCart(c)}
                            className="lws-btn-chamfer inline-flex items-center gap-1 px-3 py-1.5 font-mono text-[11px] font-bold"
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
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="col-span-full flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-[var(--lms-sky)]">
                      <Award className="h-3.5 w-3.5" /> Official Certification Programs
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveMenu(null)}
                      className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                    >
                      <span>Close</span>
                      <X className="h-3.5 w-3.5" />
                    </button>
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
                        className="flex flex-col justify-between space-y-2 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 transition hover:border-[var(--lms-sky)]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="inline-flex items-center gap-1 font-mono text-[10px] font-bold uppercase text-[var(--lms-sky)]">
                              <Award className="h-3 w-3" /> Verified Certificate
                            </p>
                            <p className="mt-1 text-xs font-bold text-[var(--text-heading)]">{c.title}</p>
                          </div>
                          <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--lms-sky)] opacity-80" />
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
          </div>
        )}

        {mobileMenuOpen && (
          <div className="space-y-3 border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-0 py-3 lg:hidden">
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

        {(resolvedSettings?.show_tech_topbar ?? true) && subjectTabs.length > 0 && (
          <div className="border-t border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 sm:px-5 lg:px-6">
            <div className="flex w-full items-center gap-1.5 overflow-x-auto font-mono text-xs font-semibold uppercase tracking-wider">
              {subjectTabs.map((c) => {
                const cleanPath = pathname.replace(/\/+$/, "");
                const isActive =
                  selectedSlug === c.slug ||
                  cleanPath === `/lms/courses/${c.slug}` ||
                  cleanPath.startsWith(`/lms/courses/${c.slug}/`);
                return (
                  <Link
                    key={c.id}
                    href={`/lms/courses/${c.slug}`}
                    onClick={() => setSelectedSlug(c.slug)}
                    className={`shrink-0 rounded-md border px-3 py-1.5 whitespace-nowrap transition ${
                      isActive
                        ? "lms-strip-active font-bold shadow-xs"
                        : "border-transparent text-[var(--text-muted)] hover:border-[var(--lms-primary)]/35 hover:bg-[var(--lms-primary)]/10 hover:text-[var(--text-heading)]"
                    }`}
                  >
                    {c.short_nav_label}
                  </Link>
                );
              })}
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
                    <span className="rounded-sm bg-[var(--lms-primary)] px-2 py-0.5 text-[11px] font-bold text-[var(--lms-primary-fg)]">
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
