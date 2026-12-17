"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Award,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  ExternalLink,
  Globe,
  GraduationCap,
  Mail,
  Menu,
  MessageSquare,
  Play,
  Quote,
  Search,
  Send,
  Sparkles,
  Star,
  ThumbsUp,
  X,
} from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { BottomSheetModal, SliderCarousel } from "@/components/ui/NavigationHelpers";
import { apiRequest, formatApiError } from "@/lib/clientApi";
import { resolveBlogTitle, resolveLMSTitle } from "@/lib/branding";
import type {
  BlogPostSummary,
  CoreBootstrapResponse,
  CourseSummary,
  ProjectItem,
  ServiceItem,
} from "@/lib/types";
import { useAppSelector } from "@/store/store";

function SectionTitle({
  title,
  accentWord,
  subtitle,
}: {
  title: string;
  accentWord?: string;
  subtitle?: string;
}) {
  const words = title.trim().split(/\s+/);
  const head = accentWord
    ? title.replace(new RegExp(`${accentWord}$`, "i"), "").trim()
    : words.length > 1
    ? words.slice(0, -1).join(" ")
    : title;
  const tail = accentWord ?? (words.length > 1 ? words[words.length - 1] : "");

  return (
    <div className="mb-4 text-center sm:mb-5">
      <h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
        {head}{" "}
        {tail && <span className="gradient-text">{tail}</span>}
      </h2>
      {subtitle && (
        <p className="mx-auto mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-300 sm:text-sm">{subtitle}</p>
      )}
      <div className="mx-auto mt-2.5 h-1 w-20 rounded-full bg-gradient-to-r from-indigo-500 to-pink-500" />
    </div>
  );
}

function GitHubMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

function SocialPlatformIcon({ platform, iconClass }: { platform: string; iconClass: string }) {
  const key = `${platform} ${iconClass}`.toLowerCase();
  if (key.includes("linkedin")) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.16 8.22C14.38 8.22 13.5 9.2 13.04 9.93V8.5H9.67C9.72 9.48 9.67 19.5 9.67 19.5H13.04V13.36C13.04 13.02 13.07 12.69 13.17 12.45C13.44 11.78 14.05 11.09 15.08 11.09C16.43 11.09 17.06 12.12 17.06 13.62V19.5H20.44V13.02Z" />
      </svg>
    );
  }
  if (key.includes("github")) return <GitHubMark className="h-4 w-4" />;
  if (key.includes("facebook")) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.87.24-1.46 1.5-1.46h1.6V5a21.5 21.5 0 0 0-2.34-.12c-2.32 0-3.9 1.42-3.9 4.02V11H7.7v3h2.66v8h3.14Z" />
      </svg>
    );
  }
  if (key.includes("instagram")) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-4 w-4" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="5" />
        <circle cx="12" cy="12" r="4" />
        <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (key.includes("youtube")) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M21.58 7.19a2.5 2.5 0 0 0-1.76-1.77C18.26 5 12 5 12 5s-6.26 0-7.82.42a2.5 2.5 0 0 0-1.76 1.77C2 8.75 2 12 2 12s0 3.25.42 4.81a2.5 2.5 0 0 0 1.76 1.77C5.74 19 12 19 12 19s6.26 0 7.82-.42a2.5 2.5 0 0 0 1.76-1.77C22 15.25 22 12 22 12s0-3.25-.42-4.81ZM10 15V9l5.2 3-5.2 3Z" />
      </svg>
    );
  }
  if (key.includes("twitter") || key.includes("x-")) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231 5.451-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" />
      </svg>
    );
  }
  if (key.includes("mail") || key.includes("email")) return <Mail className="h-4 w-4" />;
  return <Globe className="h-4 w-4" />;
}

function AnimatedContactArtwork() {
  return (
    <div className="relative flex min-h-[220px] w-full items-center justify-center py-4 select-none">
      <div className="absolute h-48 w-48 rounded-full bg-rose-500/15 blur-3xl animate-pulse" />
      <div className="animate-float-slow relative flex items-center justify-center drop-shadow-[0_0_20px_rgba(225,29,72,0.35)]">
        <svg
          viewBox="0 0 260 200"
          className="h-48 w-64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Dashed signal flight path */}
          <path
            d="M36 144 C 72 62, 168 38, 224 54"
            stroke="url(#contactArc)"
            strokeWidth="2.5"
            strokeDasharray="6 6"
            strokeLinecap="round"
          />
          {/* Floating glass envelope */}
          <rect
            x="42"
            y="64"
            width="136"
            height="92"
            rx="16"
            fill="rgba(30,41,59,0.88)"
            stroke="rgba(244,63,94,0.65)"
            strokeWidth="2"
          />
          <path
            d="M46 72 L110 116 L174 72"
            stroke="url(#envelopeFlap)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M48 148 L88 112 M172 148 L132 112"
            stroke="rgba(255,255,255,0.2)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {/* Paper plane accent */}
          <g transform="translate(182 28) rotate(12)">
            <path
              d="M2 22 L44 4 L28 40 L20 26 Z"
              fill="url(#planeGrad)"
              stroke="#fda4af"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M20 26 L44 4" stroke="#fff1f2" strokeWidth="1.4" />
          </g>
          {/* Accent sparkles */}
          <circle cx="34" cy="54" r="4" fill="#fb7185" opacity="0.85" />
          <circle cx="212" cy="142" r="5" fill="#f97316" opacity="0.75" />
          <circle cx="196" cy="112" r="2.5" fill="#38bdf8" opacity="0.8" />
          <defs>
            <linearGradient id="contactArc" x1="36" y1="144" x2="224" y2="54" gradientUnits="userSpaceOnUse">
              <stop stopColor="#f97316" stopOpacity="0.2" />
              <stop offset="1" stopColor="#e11d48" />
            </linearGradient>
            <linearGradient id="envelopeFlap" x1="46" y1="72" x2="174" y2="116" gradientUnits="userSpaceOnUse">
              <stop stopColor="#f97316" />
              <stop offset="1" stopColor="#e11d48" />
            </linearGradient>
            <linearGradient id="planeGrad" x1="2" y1="22" x2="44" y2="4" gradientUnits="userSpaceOnUse">
              <stop stopColor="#e11d48" />
              <stop offset="1" stopColor="#f97316" />
            </linearGradient>
          </defs>
        </svg>
      </div>
    </div>
  );
}

export function PortfolioExperience({
  bootstrap,
  blogPosts,
  lmsCourses,
}: {
  bootstrap: CoreBootstrapResponse | null;
  blogPosts: BlogPostSummary[];
  lmsCourses: CourseSummary[];
}) {
  const user = useAppSelector((s) => s.auth.user);

  const settings = bootstrap?.site_settings;
  const menus = bootstrap?.navbar_menus ?? [];

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [activeSection, setActiveSection] = useState("home");
  const [activeGallery, setActiveGallery] = useState<ProjectItem | null>(null);
  const [bookingService, setBookingService] = useState<ServiceItem | null>(null);
  const [toast, setToast] = useState("");
  const [blogSearch, setBlogSearch] = useState("");
  const [blogPage, setBlogPage] = useState(1);

  // Character-by-character typewriter effect matching original _home.html
  const taglineParts = useMemo(() => {
    const raw = (settings?.hero_tagline || "Python Developer | Scientific Computing | ML & Physics")
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
    return raw.length ? raw : ["Python Developer"];
  }, [settings?.hero_tagline]);

  const [typedText, setTypedText] = useState(taglineParts[0] || "Python Developer");

  useEffect(() => {
    let phraseIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timerId: ReturnType<typeof setTimeout>;

    const tick = () => {
      const current = taglineParts[phraseIdx] || "";
      if (deleting) {
        charIdx = Math.max(0, charIdx - 1);
      } else {
        charIdx = Math.min(current.length, charIdx + 1);
      }
      setTypedText(current.slice(0, charIdx));

      let delay = deleting ? 45 : 90;
      if (!deleting && charIdx === current.length) {
        deleting = true;
        delay = 1900;
      } else if (deleting && charIdx === 0) {
        deleting = false;
        phraseIdx = (phraseIdx + 1) % taglineParts.length;
        delay = 420;
      }
      timerId = setTimeout(tick, delay);
    };

    timerId = setTimeout(tick, 300);
    return () => clearTimeout(timerId);
  }, [taglineParts]);

  const [bookingForm, setBookingForm] = useState({
    client_name: "",
    client_email: "",
    client_phone: "",
    date_from: "",
    date_to: "",
    time_from: "10:00",
    time_to: "11:00",
    additional_message: "",
  });

  const [contactForm, setContactForm] = useState({
    sender_name: "",
    sender_email: "",
    sender_phone: "",
    subject: "",
    message: "",
  });

  const [teaserCode, setTeaserCode] = useState(
    "import math\nhbar = 1.0\nenergies = [round(n**2 * math.pi**2 * hbar**2 / 2, 3) for n in range(1, 5)]\nprint('1D Quantum Well Levels:', energies)"
  );
  const [teaserOut, setTeaserOut] = useState("Click Run Snippet to evaluate in Python.");

  useEffect(() => {
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      setScrollPct(total > 0 ? Math.min(100, (window.scrollY / total) * 100) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    void apiRequest("/api/v1/core/visitors/track/", {
      method: "POST",
      body: JSON.stringify({ visited_path: "/", browsing_source: document.referrer || "" }),
    });

    const sectionIds = ["home", "about", "experience", "expertise", "projects", "services", "blog-preview", "lms-preview", "contact", "reviews"];
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveSection(entry.target.id);
          }
        }
      },
      { rootMargin: "-35% 0px -55% 0px" }
    );
    for (const sid of sectionIds) {
      const el = document.getElementById(sid);
      if (el) observer.observe(el);
    }

    return () => {
      window.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingService) return;
    const res = await apiRequest<{ detail?: string }>("/api/v1/core/bookings/", {
      method: "POST",
      body: JSON.stringify({ ...bookingForm, service: bookingService.id }),
    });
    if (res.ok) {
      setBookingService(null);
      showToast(res.data.detail || "Booking submitted!");
    } else {
      showToast(formatApiError(res.data, "Please check booking dates and time fields."));
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ detail?: string }>("/api/v1/core/contact/", {
      method: "POST",
      body: JSON.stringify(contactForm),
    });
    if (res.ok) {
      setContactForm({ sender_name: "", sender_email: "", sender_phone: "", subject: "", message: "" });
      showToast(res.data.detail || "Message sent!");
    } else {
      showToast(formatApiError(res.data, "Failed to send message. Please check fields."));
    }
  };

  const handleRunTeaser = async () => {
    if (user?.has_lms_access) {
      setTeaserOut("Running inside Server Python Scientific Sandbox...");
      const res = await apiRequest<{ ok: boolean; stdout?: string; stderr?: string; detail?: string }>(
        "/api/v1/lms/playground/execute/",
        { method: "POST", body: JSON.stringify({ code: teaserCode }) }
      );
      if (!res.ok) {
        setTeaserOut(res.data.detail || res.data.stderr || `Execution error (${res.status}).`);
        return;
      }
      setTeaserOut(res.data.stdout || res.data.stderr || "Completed with no output.");
      return;
    }

    try {
      setTeaserOut("Loading in-browser Python WASM...");
      if (!window.__pv2PyodideInstance) {
        if (!window.loadPyodide) {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js";
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Could not load Python runtime."));
            document.head.appendChild(script);
          });
        }
        window.__pv2PyodideInstance = await window.loadPyodide!({
          indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/",
        });
      }
      const chunks: string[] = [];
      window.__pv2PyodideInstance.setStdout({ batched: (m) => chunks.push(m) });
      await window.__pv2PyodideInstance.runPythonAsync(teaserCode);
      setTeaserOut(chunks.join("\n") || "Completed with no output.");
    } catch {
      setTeaserOut("Sign in or open the full LMS Playground to run Python packages.");
    }
  };

  const featuredSkills = (bootstrap?.skill_categories ?? [])
    .flatMap((cat) => cat.skills)
    .filter((s) => s.is_featured_card);

  const buildSubdomainUrl = (configuredUrl: string | undefined, defaultPrefix: string, subpath = "") => {
    const cleanBase = (configuredUrl || "").trim().replace(/\/$/, "");
    if (!cleanBase || !/^https?:\/\//i.test(cleanBase)) {
      return `${defaultPrefix}${subpath}`;
    }
    if (typeof window !== "undefined") {
      try {
        const parsed = new URL(cleanBase);
        const curHost = window.location.hostname;
        if ((curHost === "127.0.0.1" && parsed.hostname === "localhost") || (curHost === "localhost" && parsed.hostname === "127.0.0.1")) {
          parsed.hostname = curHost;
          return `${parsed.toString().replace(/\/$/, "")}${subpath}`;
        }
      } catch {
        // Fallback cleanly
      }
    }
    return `${cleanBase}${subpath}`;
  };

  const blogUrl = (subpath = "") => buildSubdomainUrl(settings?.blog_app_url, "/blog", subpath);
  const lmsUrl = (subpath = "") => buildSubdomainUrl(settings?.lms_app_url, "/lms", subpath);

  const filteredBlogPosts = useMemo(() => {
    const needle = blogSearch.trim().toLowerCase();
    return blogPosts.filter(
      (p) =>
        !needle ||
        p.title.toLowerCase().includes(needle) ||
        p.excerpt.toLowerCase().includes(needle) ||
        (p.category?.name || "").toLowerCase().includes(needle)
    );
  }, [blogPosts, blogSearch]);

  const BLOG_PAGE_SIZE = 3;
  const totalBlogPages = Math.max(1, Math.ceil(filteredBlogPosts.length / BLOG_PAGE_SIZE));
  const safeBlogPage = Math.min(blogPage, totalBlogPages);
  const paginatedBlogPosts = filteredBlogPosts.slice(
    (safeBlogPage - 1) * BLOG_PAGE_SIZE,
    safeBlogPage * BLOG_PAGE_SIZE
  );

  // Use Learners' Review title everywhere (overriding legacy default "Client Reviews")
  const learnersReviewTitle =
    !settings?.reviews_section_title || settings.reviews_section_title.trim().toLowerCase() === "client reviews"
      ? "Learners' Review"
      : settings.reviews_section_title;

  const reviews = bootstrap?.reviews ?? [];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#0f172a] text-slate-100">
      {/* Scroll progress hairline */}
      <div className="fixed left-0 right-0 top-0 z-50 h-0.5 bg-transparent">
        <div
          className="h-full bg-gradient-to-r from-orange-500 via-pink-500 to-emerald-400 transition-all"
          style={{ width: `${scrollPct}%` }}
        />
      </div>

      {/* Original-style Top Navbar: Logo/Name Left, Menus Right-Aligned, Zero Sign-In Button */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0f172a]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[1680px] items-center justify-between gap-4 px-[47px] sm:h-16 sm:px-[63px] lg:px-[79px]">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.history.replaceState(null, "", "/");
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="flex items-center gap-2.5 shrink-0"
          >
            {settings?.logo && (
              <img src={settings.logo} alt={settings.brand_name} className="h-8 w-8 rounded-lg object-cover" />
            )}
            <span className="font-script gradient-text text-2xl font-bold tracking-wide sm:text-3xl">
              {settings?.nav_name || "Portfolio"}
            </span>
          </a>

          <div className="ml-auto flex items-center gap-4">
            <nav className="hidden items-center gap-6 lg:flex">
              {menus.map((item) => {
                const href =
                  item.target_type === "section"
                    ? `#${item.target_identifier}`
                    : item.target_identifier === "/blog"
                    ? blogUrl("")
                    : item.target_identifier === "/lms"
                    ? lmsUrl("")
                    : item.target_identifier;
                const isActive = item.target_type === "section" && activeSection === item.target_identifier;
                return (
                  <a
                    key={item.id}
                    href={href}
                    target={item.open_in_new_tab ? "_blank" : undefined}
                    rel={item.open_in_new_tab ? "noopener noreferrer" : undefined}
                    className={`relative inline-flex items-center py-1 text-[15px] font-medium transition-colors ${
                      isActive ? "text-orange-400" : "text-slate-200 hover:text-orange-400"
                    }`}
                  >
                    <span>{item.name}</span>
                    {isActive && (
                      <span className="absolute -bottom-1 left-0 h-0.5 w-full rounded-full bg-gradient-to-r from-orange-500 to-pink-500" />
                    )}
                  </a>
                );
              })}
            </nav>

            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-[#0f172a]/95 px-[47px] py-3 sm:px-[63px] lg:hidden">
            <div className="grid grid-cols-2 gap-2">
              {menus.map((item) => {
                const mobileHref =
                  item.target_type === "section"
                    ? `#${item.target_identifier}`
                    : item.target_identifier === "/blog"
                    ? blogUrl("")
                    : item.target_identifier === "/lms"
                    ? lmsUrl("")
                    : item.target_identifier;
                return (
                  <a
                    key={item.id}
                    href={mobileHref}
                    target={item.open_in_new_tab ? "_blank" : undefined}
                    rel={item.open_in_new_tab ? "noopener noreferrer" : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex min-h-[42px] items-center justify-between rounded-xl border border-white/10 px-3 text-base font-medium text-slate-200 hover:border-orange-500/40"
                  >
                    <span>{item.name}</span>
                  </a>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-400/40 bg-slate-900/95 px-4 py-3 text-sm text-emerald-300 shadow-2xl">
          {toast}
        </div>
      )}

      <main>
        {/* 1. HOME / HERO SECTION — Matching sandwipdas.com layout, fonts, and "Welcome to My World" */}
        <section
          id="home"
          className="relative flex min-h-[calc(100vh-4rem)] items-center justify-center overflow-hidden bg-gradient-to-r from-[#1a1a2e] via-[#2e1a3d] to-[#4a3526] py-10 sm:py-14"
        >
          {settings?.hero_bg_image && (
            <img
              src={settings.hero_bg_image}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15 blur-[1px]"
            />
          )}
          <div className="pointer-events-none absolute left-0 top-0 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-500/20 opacity-50 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 right-0 h-96 w-96 translate-x-1/2 translate-y-1/2 rounded-full bg-pink-500/20 opacity-50 blur-3xl" />

          <div className="relative z-10 mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">
            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-2">
              {/* Left: Text */}
              <div className="order-2 space-y-5 text-center md:order-1 md:text-left">
                <p className="mb-2 text-base font-bold tracking-[3px] text-orange-500">
                  {settings?.hero_greeting && settings.hero_greeting !== "Hello, I am"
                    ? settings.hero_greeting
                    : "Welcome to My World"}
                </p>

                <h1 className="text-3xl font-bold leading-tight text-white md:text-5xl">
                  <span className="block">Hi, I&apos;m</span>
                  <span className="gradient-text">{settings?.hero_name || "Sandwip"}</span>
                </h1>

                {/* Dynamic Skills Typewriter Box */}
                <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-5 py-3.5 text-lg font-bold text-gray-200 shadow-lg backdrop-blur-md transition duration-300 hover:bg-white/10 sm:text-xl md:justify-start md:text-2xl">
                  <span>I have expertise in</span>
                  <span className="gradient-text">{typedText}</span>
                  <span className="inline-block h-5 w-0.5 animate-pulse bg-orange-400" />
                </div>

                {/* Interactive Description Card */}
                {settings?.hero_description && (
                  <div className="rounded-xl border border-white/10 bg-white/5 p-5 text-left shadow-lg backdrop-blur-md transition duration-300 hover:bg-white/10 sm:p-6">
                    <p className="whitespace-pre-line text-sm leading-relaxed text-gray-200 sm:text-base">
                      {settings.hero_description}
                    </p>
                  </div>
                )}

                {/* Circular Social Links Row */}
                {(bootstrap?.social_links?.length ?? 0) > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-3.5 pt-1 md:justify-start">
                    {bootstrap!.social_links.map((s) => (
                      <a
                        key={s.id}
                        href={s.profile_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={s.platform_name}
                        aria-label={s.platform_name}
                        className="flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/5 text-white transition-all duration-300 hover:-translate-y-1 hover:border-orange-500 hover:bg-orange-500 hover:text-white hover:shadow-lg hover:shadow-orange-500/30 sm:h-12 sm:w-12"
                      >
                        <SocialPlatformIcon platform={s.platform_name} iconClass={s.icon_class} />
                      </a>
                    ))}
                  </div>
                )}

                {/* Action Buttons (preserving Blog & LMS actions alongside Hire Me & My Resume) */}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2 md:justify-start">
                  <a href="#contact">
                    <GlossyButton className="rounded-full px-7 py-3">
                      <span>{settings?.hero_primary_cta_text || "Hire Me"}</span>
                    </GlossyButton>
                  </a>
                  {settings?.resume_file && (
                    <a href={settings.resume_file} target="_blank" rel="noopener noreferrer">
                      <GlossyButton variant="secondary" className="rounded-full px-6 py-3">
                        <span>{settings?.hero_secondary_cta_text || "My Resume"}</span>
                      </GlossyButton>
                    </a>
                  )}
                  <a href={blogUrl("")} target="_blank" rel="noopener noreferrer">
                    <GlossyButton variant="secondary" className="rounded-full px-5 py-3">
                      <BookOpen className="h-4 w-4 text-pink-400" />
                      <span>{resolveBlogTitle(settings?.blog_preview_title)}</span>
                    </GlossyButton>
                  </a>
                  <a href={lmsUrl("")} target="_blank" rel="noopener noreferrer">
                    <GlossyButton variant="emerald" className="rounded-full px-5 py-3">
                      <GraduationCap className="h-4 w-4" />
                      <span>{resolveLMSTitle(settings?.lms_preview_title)}</span>
                    </GlossyButton>
                  </a>
                </div>
              </div>

              {/* Right: Profile Image */}
              <div className="relative order-1 mb-6 flex justify-center md:order-2 md:mb-0 md:justify-end">
                <div className="group relative inline-block">
                  <div className="absolute inset-0 animate-pulse rounded-3xl bg-gradient-to-r from-orange-500 to-pink-500 opacity-30 blur-2xl" />
                  <div className="absolute -inset-[3px] rounded-[30px] bg-gradient-to-r from-orange-500 via-[#FF8E53] to-pink-500 opacity-80 shadow-[0_0_30px_rgba(249,115,22,0.4)] transition duration-500 group-hover:scale-105" />
                  {settings?.hero_profile_image ? (
                    <img
                      src={settings.hero_profile_image}
                      alt={settings.hero_name || "Profile"}
                      className="relative z-10 block aspect-[4/5] w-full max-w-[85vw] rounded-3xl border border-white/10 bg-gray-900/30 object-cover backdrop-blur-sm transition duration-500 group-hover:scale-105 sm:max-w-[380px] md:max-w-[440px] lg:max-w-[480px]"
                    />
                  ) : (
                    <div className="relative z-10 flex aspect-[4/5] w-full max-w-[85vw] flex-col items-center justify-center rounded-3xl border border-white/20 bg-gray-900/90 text-slate-400 transition duration-500 group-hover:scale-105 sm:max-w-[380px] md:max-w-[440px]">
                      <Code2 className="h-20 w-20 text-orange-400" />
                      <span className="mt-3 text-sm font-semibold text-slate-300">
                        {settings?.brand_name || "Portfolio"}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. ABOUT ME — Two Balanced Cards: Left = Academic Background, Right = Mission & Vision */}
        <section id="about" className="portfolio-dark-band py-9 sm:py-10">
          <div className="mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">
            <SectionTitle
              title={settings?.about_title || "About Me"}
              subtitle={settings?.about_who_am_i || "Academic journey, engineering foundation, and research focus."}
            />

            <div className="grid items-stretch gap-5 lg:grid-cols-2">
              {/* Left Div: Academic Background */}
              <div className="portfolio-glass-card flex flex-col rounded-xl p-4 sm:p-5">
                <h3 className="mb-3 text-lg font-bold text-white sm:text-xl">
                  Academic <span className="text-orange-400">Background</span>
                </h3>
                <div className="flex-1 space-y-2.5">
                  {(bootstrap?.academic_backgrounds.length ?? 0) === 0 ? (
                    <p className="text-sm italic text-slate-300">No academic background added yet.</p>
                  ) : (
                    bootstrap!.academic_backgrounds.map((acad) => (
                      <div
                        key={acad.id}
                        className="rounded-xl border border-white/12 border-l-4 border-l-orange-500 bg-[#090b10]/80 p-3.5"
                      >
                        <div className="flex items-start gap-3">
                          {acad.institution_logo ? (
                            <img
                              src={acad.institution_logo}
                              alt={acad.institution_name}
                              className="h-11 w-11 shrink-0 rounded-lg bg-white p-1 object-contain"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-orange-500/15 text-orange-400">
                              <GraduationCap className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="text-sm font-bold text-white sm:text-base">{acad.degree_name}</h4>
                              {acad.institution_link && (
                                <a
                                  href={acad.institution_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="shrink-0 text-slate-300 hover:text-orange-400"
                                  aria-label={acad.institution_name}
                                >
                                  <ExternalLink className="h-4 w-4" />
                                </a>
                              )}
                            </div>
                            <p className="text-xs font-semibold text-orange-400">{acad.institution_name}</p>
                            {acad.summary_text && (
                              <p className="pt-0.5 text-xs leading-relaxed text-slate-300 sm:text-sm">{acad.summary_text}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Right Div: Mission & Vision */}
              <div className="portfolio-glass-card flex flex-col rounded-xl p-4 sm:p-5">
                <h3 className="mb-3 text-lg font-bold text-white sm:text-xl">
                  Mission &amp; <span className="text-pink-400">Vision</span>
                </h3>
                <div className="flex flex-1 flex-col justify-center rounded-xl border border-white/12 bg-[#090b10]/80 p-4 sm:p-5">
                  <p className="whitespace-pre-line text-sm leading-relaxed text-slate-200 sm:text-base">
                    {settings?.about_description || "Passionate educator, researcher, and full-stack software engineer."}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. MY EXPERIENCE */}
        {(bootstrap?.experiences.length ?? 0) > 0 && (
          <section id="experience" className="portfolio-section-band py-9 sm:py-10">
            <div className="mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">
              <SectionTitle
                title={settings?.experience_section_title || "My Experience"}
                subtitle="Professional software roles, research engagements, and technical leadership."
              />

              <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                {bootstrap!.experiences.map((exp) => (
                  <div key={exp.id} className="portfolio-glass-card flex flex-col justify-between rounded-xl p-4">
                    <div>
                      <div className="mb-2.5 flex items-center justify-between gap-2.5">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 shadow-md">
                          {exp.company_logo ? (
                            <img src={exp.company_logo} alt={exp.company_name} className="h-full w-full object-contain" />
                          ) : (
                            <Briefcase className="h-6 w-6 text-slate-800" />
                          )}
                        </div>
                        <span className="rounded-full border border-orange-500/35 bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-orange-300">
                          {exp.start_date} – {exp.is_current ? "Present" : exp.end_date}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-white">{exp.designation}</h3>
                      <p className="mt-0.5 text-xs font-semibold text-orange-400">{exp.company_name}</p>
                      <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-300 sm:text-sm">{exp.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 4. MY EXPERTISE — Flat headings outside cards (matching Technical Skills) */}
        <section id="expertise" className="portfolio-dark-band relative py-9 sm:py-10">
          <div className="mx-auto w-full max-w-[1680px] space-y-6 px-[47px] sm:px-[63px] lg:px-[79px]">
            <SectionTitle
              title={settings?.technical_skills_title || "My Expertise"}
              subtitle={
                settings?.technical_skills_description ||
                "Verified trainings, global certifications, and scientific computing stack."
              }
            />

            {((bootstrap?.trainings.length ?? 0) > 0 || (bootstrap?.certifications.length ?? 0) > 0) && (
              <div className="grid gap-5 lg:grid-cols-2">
                {/* Professional Trainings — Heading outside, cards directly listed */}
                <div className="space-y-3">
                  <h3 className="text-base font-semibold text-white sm:text-lg">
                    Professional <span className="text-orange-400">Trainings</span>
                  </h3>
                  <div className="space-y-2.5">
                    {(bootstrap?.trainings ?? []).length === 0 ? (
                      <div className="portfolio-glass-card rounded-xl p-4 text-sm italic text-slate-300">
                        No professional trainings listed yet.
                      </div>
                    ) : (
                      bootstrap!.trainings.map((item) => (
                        <div
                          key={item.id}
                          className="portfolio-glass-card flex flex-col gap-3 rounded-xl p-3.5 sm:flex-row sm:items-center"
                        >
                          {item.badge_image ? (
                            <img
                              src={item.badge_image}
                              alt={item.course_name}
                              className="h-14 w-16 shrink-0 rounded-lg bg-white/5 object-cover"
                            />
                          ) : (
                            <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                              <Award className="h-6 w-6" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-bold text-white">{item.course_name}</h4>
                            <p className="text-xs text-slate-200">{item.organization_name}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                                {item.delivery_mode}
                              </span>
                              {item.verification_link && (
                                <a
                                  href={item.verification_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-orange-500 to-pink-500 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white hover:opacity-90"
                                >
                                  Verify <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Global Certifications — Heading outside, cards directly listed */}
                <div className="space-y-3">
                  <h3 className="text-base font-semibold text-white sm:text-lg">
                    Global <span className="text-pink-400">Certifications</span>
                  </h3>
                  <div className="space-y-2.5">
                    {(bootstrap?.certifications ?? []).length === 0 ? (
                      <div className="portfolio-glass-card rounded-xl p-4 text-sm italic text-slate-300">
                        No global certifications listed yet.
                      </div>
                    ) : (
                      bootstrap!.certifications.map((item) => (
                        <div
                          key={item.id}
                          className="portfolio-glass-card flex flex-col gap-3 rounded-xl p-3.5 sm:flex-row sm:items-center"
                        >
                          {item.badge_image ? (
                            <img
                              src={item.badge_image}
                              alt={item.course_name}
                              className="h-14 w-16 shrink-0 rounded-lg bg-white/5 object-cover"
                            />
                          ) : (
                            <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
                              <Award className="h-6 w-6" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-bold text-white">{item.course_name}</h4>
                            <p className="text-xs text-slate-200">{item.organization_name}</p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-2">
                              <span className="rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase text-sky-300">
                                {item.delivery_mode}
                              </span>
                              {item.verification_link && (
                                <a
                                  href={item.verification_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-orange-500 to-pink-500 px-2.5 py-0.5 text-[10px] font-bold uppercase text-white hover:opacity-90"
                                >
                                  Verify <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Row 2: Technical Skills Categories + Skill Cards */}
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-6">
                <h3 className="text-base font-semibold text-white sm:text-lg">
                  Technical <span className="text-orange-400">Skills</span>
                </h3>

                <div className="portfolio-glass-card space-y-3 rounded-xl p-4">
                  {(bootstrap?.skill_categories ?? []).map((cat, idx) => (
                    <div key={cat.id}>
                      {idx > 0 && <div className="mb-3 h-px w-full bg-white/12" />}
                      <h4 className="mb-2 flex items-center text-sm font-bold text-white sm:text-base">
                        <span className="mr-2.5 h-4 w-1.5 rounded-full bg-gradient-to-b from-orange-500 to-pink-500" />
                        {cat.name}
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {cat.skills.map((skill) => (
                          <span
                            key={skill.id}
                            className="rounded-lg border border-white/15 px-3 py-1 text-xs font-medium text-white transition hover:-translate-y-0.5 hover:border-orange-500 hover:bg-white/5"
                          >
                            {skill.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3 lg:col-span-6">
                <h3 className="text-base font-semibold text-white sm:text-lg">
                  Core Stack &amp; <span className="text-pink-400">Tooling</span>
                </h3>
                <div className="portfolio-glass-card rounded-xl p-4">
                  {featuredSkills.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-200">
                      Featured skill cards configured in admin appear here.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
                      {featuredSkills.map((fs) => {
                        const tint = fs.technology?.dominant_color || "#f97316";
                        return (
                          <div
                            key={`feat_${fs.id}`}
                            className="group flex aspect-[4/3] flex-col items-center justify-center rounded-xl border p-2.5 text-center transition duration-300 hover:-translate-y-1"
                            style={{
                              borderColor: `${tint}55`,
                              background: `linear-gradient(145deg, ${tint}24, rgba(9,11,16,0.88))`,
                            }}
                          >
                            <div
                              className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-xs font-extrabold text-white"
                              style={{ backgroundColor: `${tint}35`, border: `1px solid ${tint}75` }}
                            >
                              {fs.name.slice(0, 2).toUpperCase()}
                            </div>
                            <span className="text-xs font-bold text-white">{fs.name}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. FEATURED PROJECTS */}
        {(bootstrap?.projects.length ?? 0) > 0 && (
          <section id="projects" className="portfolio-section-band py-9 sm:py-10">
            <div className="mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">
              <SectionTitle
                title={settings?.projects_section_title || "Featured Projects"}
                subtitle={settings?.projects_description || "Selected software architectures, research tools, and web platforms."}
              />

              <SliderCarousel>
                {bootstrap!.projects.map((proj) => (
                  <div
                    key={proj.id}
                    className="portfolio-glass-card group flex h-full flex-col overflow-hidden rounded-xl"
                  >
                    <div className="relative h-44 overflow-hidden bg-[#0d1117]">
                      {proj.cover_image ? (
                        <img
                          src={proj.cover_image}
                          alt={proj.title}
                          className="h-full w-full object-cover transition duration-700 group-hover:scale-110"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[#121722] text-slate-400">
                          <Code2 className="h-10 w-10" />
                        </div>
                      )}
                      <div className="absolute inset-0 z-10 flex items-center justify-center gap-3 bg-black/70 opacity-0 backdrop-blur-sm transition duration-300 group-hover:opacity-100">
                        {proj.live_link && (
                          <a
                            href={proj.live_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="View Live"
                            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-orange-500 text-white shadow-lg transition hover:scale-110 hover:bg-white hover:text-orange-600"
                          >
                            <ExternalLink className="h-4 w-4" />
                          </a>
                        )}
                        {proj.repo_link && (
                          <a
                            href={proj.repo_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="View Code"
                            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-slate-800 text-white shadow-lg transition hover:scale-110 hover:bg-white hover:text-slate-900"
                          >
                            <GitHubMark className="h-4 w-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveGallery(proj)}
                          title="Open Gallery"
                          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-pink-600 text-white shadow-lg transition hover:scale-110"
                        >
                          <Sparkles className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <h3 className="line-clamp-2 text-lg font-bold text-white transition-colors group-hover:text-rose-400">
                        {proj.title}
                      </h3>
                      <p className="mt-1 line-clamp-3 flex-1 text-xs leading-relaxed text-slate-300 sm:text-sm">
                        {proj.description}
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-2 sm:hidden">
                        {proj.live_link && (
                          <a
                            href={proj.live_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            <ExternalLink className="h-3 w-3" /> Live
                          </a>
                        )}
                        {proj.repo_link && (
                          <a
                            href={proj.repo_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            <GitHubMark className="h-3 w-3" /> Code
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveGallery(proj)}
                          className="inline-flex items-center gap-1 rounded-lg bg-pink-600 px-2.5 py-1 text-[11px] font-bold text-white"
                        >
                          <Sparkles className="h-3 w-3" /> Gallery
                        </button>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/15 pt-2.5">
                        {proj.technologies.map((t) => (
                          <span
                            key={t.id}
                            className="rounded-md bg-orange-500/15 px-2 py-0.5 text-[11px] font-semibold text-orange-300"
                          >
                            {t.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </SliderCarousel>
            </div>
          </section>
        )}

        {/* 6. MY SERVICES */}
        {(bootstrap?.services.length ?? 0) > 0 && (
          <section id="services" className="portfolio-dark-band py-9 sm:py-10">
            <div className="mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">
              <SectionTitle
                title={settings?.services_section_title || "My Services"}
                subtitle={settings?.services_description || "Technical consulting, system design, and computational Python advisory."}
              />

              <div className="grid gap-3.5 md:grid-cols-2">
                {bootstrap!.services.map((svc) => (
                  <div
                    key={svc.id}
                    className="portfolio-glass-card flex flex-col justify-between rounded-xl p-4 sm:p-5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-rose-500/35 bg-rose-500/15 text-rose-400">
                          <Briefcase className="h-5 w-5" />
                        </div>
                        <h3 className="text-lg font-bold text-white sm:text-xl">{svc.title}</h3>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">{svc.short_summary}</p>

                      {svc.features.length > 0 && (
                        <ul className="space-y-1.5 pt-1">
                          {svc.features.map((f) => (
                            <li key={f.id} className="flex items-start gap-2 text-xs text-slate-200 sm:text-sm">
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                              <span>{f.feature_text}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="mt-3.5 pt-1">
                      <GlossyButton onClick={() => setBookingService(svc)} className="w-full rounded-full py-2">
                        Book Now
                      </GlossyButton>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 7. MY BLOG PREVIEW */}
        <section id="blog-preview" className="portfolio-section-band py-9 sm:py-10">
          <div className="mx-auto w-full max-w-[1680px] space-y-3.5 px-[47px] sm:px-[63px] lg:px-[79px]">
            <SectionTitle
              title={resolveBlogTitle(settings?.blog_preview_title)}
              subtitle={settings?.blog_preview_description || "Engineering essays, mathematical walkthroughs, and applied research notes."}
            />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full max-w-sm">
                  <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                  <input
                    value={blogSearch}
                    onChange={(e) => {
                      setBlogSearch(e.target.value);
                      setBlogPage(1);
                    }}
                    placeholder="Search articles by title or category..."
                    className="glossy-field min-h-[42px] w-full rounded-xl pl-10 pr-3 text-sm"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {totalBlogPages > 1 && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs">
                      <button
                        type="button"
                        aria-label="Previous blog page"
                        disabled={safeBlogPage <= 1}
                        onClick={() => setBlogPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg p-1 text-slate-200 hover:bg-white/10 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <span className="font-semibold text-slate-300">
                        {safeBlogPage} / {totalBlogPages}
                      </span>
                      <button
                        type="button"
                        aria-label="Next blog page"
                        disabled={safeBlogPage >= totalBlogPages}
                        onClick={() => setBlogPage((p) => Math.min(totalBlogPages, p + 1))}
                        className="rounded-lg p-1 text-slate-200 hover:bg-white/10 disabled:opacity-40"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}

                  <a href={blogUrl("")} target="_blank" rel="noopener noreferrer">
                    <GlossyButton>
                      <BookOpen className="h-4 w-4" />
                      <span>{settings?.blog_preview_cta_text || "Explore My Blog"}</span>
                    </GlossyButton>
                  </a>
                </div>
              </div>

              {paginatedBlogPosts.length > 0 ? (
                <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
                  {paginatedBlogPosts.map((post) => (
                    <a
                      key={post.id}
                      href={blogUrl(`/${post.slug}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group"
                    >
                      <div className="portfolio-glass-card flex h-full flex-col overflow-hidden rounded-xl">
                        {post.cover_image ? (
                          <img
                            src={post.cover_image}
                            alt={post.title}
                            className="h-40 w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-28 items-center justify-center bg-[#0d1117] text-orange-400">
                            <BookOpen className="h-8 w-8" />
                          </div>
                        )}
                        <div className="flex flex-1 flex-col justify-between p-4">
                          <div className="space-y-1.5">
                            {post.category?.name && (
                              <span className="inline-block rounded-full bg-[#2ecc71]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#2ecc71]">
                                {post.category.name}
                              </span>
                            )}
                            <h3 className="text-base font-bold text-white transition group-hover:text-orange-400 sm:text-lg">
                              {post.title}
                            </h3>
                            <p className="line-clamp-3 text-xs leading-relaxed text-slate-300">{post.excerpt}</p>
                          </div>
                          <div className="mt-2.5 flex items-center justify-between border-t border-white/12 pt-2.5 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="h-3.5 w-3.5 text-orange-400" /> {post.reading_time_minutes} min read
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <ThumbsUp className="h-3 w-3" /> {post.like_count}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MessageSquare className="h-3 w-3" /> {post.comment_count}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-white/12 bg-white/5 p-5 text-center text-sm text-white">
                  No blog articles match &ldquo;{blogSearch}&rdquo;.
                </p>
              )}
          </div>
        </section>

        {/* 8. LEARN WITH SANDWIP — Same centered SectionTitle & subtitle style */}
        <section id="lms-preview" className="portfolio-dark-band py-9 sm:py-10">
          <div className="mx-auto w-full max-w-[1680px] space-y-3.5 px-[47px] sm:px-[63px] lg:px-[79px]">
            <SectionTitle
              title={resolveLMSTitle(settings?.lms_preview_title)}
              subtitle={
                settings?.lms_preview_description ||
                "Structured Python, Data Science, and Computational Physics curriculum with live code execution."
              }
            />

            <div className="flex justify-end">
              <a href={lmsUrl("")} target="_blank" rel="noopener noreferrer">
                <GlossyButton variant="emerald">
                  <GraduationCap className="h-4 w-4" />
                  <span>{settings?.lms_preview_cta_text || "Open Learning Portal"}</span>
                </GlossyButton>
              </a>
            </div>

            <div className="grid gap-3.5 lg:grid-cols-12">
              <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
                  {lmsCourses.slice(0, 4).map((course) => (
                    <a
                      key={course.id}
                      href={lmsUrl(`/courses/${course.slug}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <div className="portfolio-glass-card flex h-full flex-col justify-between rounded-xl p-3.5 transition hover:border-emerald-400/60">
                        <div>
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-emerald-400">{course.short_nav_label}</span>
                            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                              {course.course_type === "free"
                                ? "Free"
                                : `${course.pricing.currency} ${course.pricing.final_fee}`}
                            </span>
                          </div>
                          <h4 className="mt-1.5 font-bold text-white">{course.title}</h4>
                          <p className="mt-1 line-clamp-2 text-xs text-slate-300">{course.short_description}</p>
                        </div>
                      </div>
                    </a>
                  ))}
                </div>

                <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-[#0d1117] p-3.5 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      Interactive Python Teaser
                    </span>
                    <GlossyButton variant="emerald" onClick={handleRunTeaser} className="min-h-[32px] px-3 py-1 text-xs">
                      <Play className="h-3.5 w-3.5" />
                      <span>Run Code</span>
                    </GlossyButton>
                  </div>
                  <textarea
                    value={teaserCode}
                    onChange={(e) => setTeaserCode(e.target.value)}
                    rows={4}
                    className="w-full rounded-lg border border-white/15 bg-[#121722] p-2.5 font-mono text-xs text-white focus:border-emerald-400 focus:outline-none"
                  />
                  <pre className="rounded-lg bg-black/50 p-2.5 font-mono text-xs text-emerald-300">{teaserOut}</pre>
                </div>
              </div>
          </div>
        </section>

        {/* 9. LET'S CONTACT! */}
        <section id="contact" className="portfolio-section-band py-9 sm:py-10">
          <div className="mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">
            <SectionTitle
              title={settings?.contact_heading || "Let's Contact!"}
              subtitle={settings?.contact_sub_heading || "Reach out for collaborations, consulting, or technical inquiries."}
            />

            <div className="flex flex-col gap-3.5 lg:flex-row lg:items-stretch">
              {/* Left Div: Highlight Subheading + Text + Prominent Contact Icon */}
              <div className="portfolio-glass-card flex flex-1 flex-col justify-between rounded-2xl p-4 sm:p-5">
                <div className="space-y-2">
                  <h3 className="text-xl font-extrabold text-[#f43f5e] sm:text-2xl">
                    {settings?.contact_sub_heading || "Have a project, research collaboration, or consultation in mind?"}
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                    {settings?.contact_text ||
                      "Feel free to reach out using the form. I respond directly to technical, consulting, and teaching inquiries."}
                  </p>
                </div>

                <AnimatedContactArtwork />
              </div>

              {/* Right Div: "Contact With Me" Form */}
              <div className="portfolio-glass-card flex-1 rounded-2xl p-4 sm:p-5">
                <div className="mb-3">
                  <h3 className="text-xl font-bold text-white">Contact With Me</h3>
                  <div className="mt-1 h-1 w-14 rounded-full bg-white" />
                </div>

                <form onSubmit={handleContactSubmit} className="space-y-2.5">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <GlossyInput
                      label="Your Name"
                      placeholder="Enter your full name"
                      value={contactForm.sender_name}
                      onChange={(e) => setContactForm({ ...contactForm, sender_name: e.target.value })}
                      required
                    />
                    <GlossyInput
                      label="Email Address"
                      type="email"
                      placeholder="you@example.com"
                      value={contactForm.sender_email}
                      onChange={(e) => setContactForm({ ...contactForm, sender_email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <GlossyInput
                      label="Phone (Optional)"
                      placeholder="+880 1XXX-XXXXXX"
                      value={contactForm.sender_phone}
                      onChange={(e) => setContactForm({ ...contactForm, sender_phone: e.target.value })}
                    />
                    <GlossyInput
                      label="Subject"
                      placeholder="Project or inquiry subject"
                      value={contactForm.subject}
                      onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                      required
                    />
                  </div>
                  <GlossyTextarea
                    label="Message"
                    rows={3}
                    placeholder="Write your message here..."
                    value={contactForm.message}
                    onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                    required
                  />
                  <GlossyButton type="submit" className="w-full py-2">
                    <Send className="h-4 w-4" />
                    <span>Send Message</span>
                  </GlossyButton>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* 10. LEARNERS' REVIEW — Same centered SectionTitle & subtitle style */}
        {reviews.length > 0 && (
          <section id="reviews" className="portfolio-dark-band border-t border-white/10 py-9 sm:py-10">
            <div className="mx-auto w-full max-w-[1680px] space-y-4 px-[47px] sm:px-[63px] lg:px-[79px]">
              <SectionTitle
                title={learnersReviewTitle}
                subtitle="Feedback from learners studying Python, Data Science, and Computational Physics."
              />

              <SliderCarousel
                autoPlayMs={4500}
                itemClassName="w-[78%] max-w-[280px] shrink-0 snap-start sm:w-[265px] lg:w-[275px]"
              >
                {reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="group relative flex min-h-[350px] flex-col items-center justify-between rounded-2xl border border-white/15 bg-gradient-to-br from-teal-500/15 to-emerald-500/5 p-5 text-center backdrop-blur-xl transition duration-500 hover:-translate-y-1 hover:border-teal-400/45 sm:min-h-[370px]"
                  >
                    <div className="flex flex-col items-center">
                      {rev.avatar_image ? (
                        <img
                          src={rev.avatar_image}
                          alt={rev.reviewer_name}
                          className="mb-2.5 h-14 w-14 rounded-full border-2 border-white/20 object-cover shadow-lg"
                        />
                      ) : (
                        <div className="mb-2.5 flex h-14 w-14 items-center justify-center rounded-full border-2 border-white/20 bg-gradient-to-br from-teal-400 to-emerald-600 text-xl font-bold text-white shadow-lg">
                          {rev.reviewer_name.slice(0, 1).toUpperCase()}
                        </div>
                      )}

                      <h4 className="text-base font-bold text-white group-hover:text-teal-300">{rev.reviewer_name}</h4>
                      <p className="mt-0.5 text-xs font-medium text-teal-300">
                        {[rev.profession, rev.location].filter(Boolean).join(" | ")}
                      </p>

                      <div className="my-2.5 flex items-center gap-1 text-yellow-400">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <Star
                            key={i}
                            className={`h-3.5 w-3.5 ${i < rev.rating ? "fill-current" : "text-slate-600"}`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="relative flex flex-1 flex-col justify-center border-t border-white/10 pt-3">
                      <Quote className="mx-auto mb-1.5 h-4 w-4 text-teal-300/50" />
                      <p className="line-clamp-6 text-xs italic leading-relaxed text-slate-200 sm:text-sm">
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                    </div>
                  </div>
                ))}
              </SliderCarousel>
            </div>
          </section>
        )}
      </main>

      {/* Footer matching _footer.html */}
      <footer className="border-t border-white/10 bg-[#090b10] py-4">
        <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-4 px-[47px] text-xs font-semibold text-white sm:px-[63px] lg:px-[79px]">
          <span>
            &copy; {new Date().getFullYear()} {settings?.footer_copyright || settings?.brand_name || "Portfolio V2"}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            {(bootstrap?.social_links ?? []).map((s) => (
              <a
                key={s.id}
                href={s.profile_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-white transition hover:scale-110 hover:text-orange-400"
                aria-label={s.platform_name}
              >
                <SocialPlatformIcon platform={s.platform_name} iconClass={s.icon_class} />
              </a>
            ))}
          </div>
        </div>
      </footer>

      <BottomSheetModal open={Boolean(activeGallery)} onClose={() => setActiveGallery(null)} title={activeGallery?.title || ""}>
        {activeGallery && (
          <div className="space-y-3">
            <p className="text-sm text-[var(--text-prose)]">{activeGallery.description}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {activeGallery.cover_image && (
                <img src={activeGallery.cover_image} alt={activeGallery.title} className="rounded-xl object-cover" />
              )}
              {activeGallery.gallery_images.map((g) => (
                <figure key={g.id} className="space-y-1">
                  <img src={g.image} alt={g.caption} className="rounded-xl object-cover" />
                  {g.caption && <figcaption className="text-[11px] text-slate-400">{g.caption}</figcaption>}
                </figure>
              ))}
            </div>
          </div>
        )}
      </BottomSheetModal>

      <BottomSheetModal
        open={Boolean(bookingService)}
        onClose={() => setBookingService(null)}
        title={`Book: ${bookingService?.title || ""}`}
      >
        <form onSubmit={handleBookingSubmit} className="space-y-2.5">
          <GlossyInput
            label="Full Name"
            placeholder="Enter your full name"
            value={bookingForm.client_name}
            onChange={(e) => setBookingForm({ ...bookingForm, client_name: e.target.value })}
            required
          />
          <div className="grid gap-2.5 sm:grid-cols-2">
            <GlossyInput
              label="Email"
              type="email"
              placeholder="you@example.com"
              value={bookingForm.client_email}
              onChange={(e) => setBookingForm({ ...bookingForm, client_email: e.target.value })}
              required
            />
            <GlossyInput
              label="Phone"
              placeholder="+880 1XXX-XXXXXX"
              value={bookingForm.client_phone}
              onChange={(e) => setBookingForm({ ...bookingForm, client_phone: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <GlossyInput
              label="Date From"
              type="date"
              value={bookingForm.date_from}
              onChange={(e) => setBookingForm({ ...bookingForm, date_from: e.target.value })}
              required
            />
            <GlossyInput
              label="Date To"
              type="date"
              value={bookingForm.date_to}
              onChange={(e) => setBookingForm({ ...bookingForm, date_to: e.target.value })}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <GlossyInput
              label="Time From"
              type="time"
              value={bookingForm.time_from}
              onChange={(e) => setBookingForm({ ...bookingForm, time_from: e.target.value })}
              required
            />
            <GlossyInput
              label="Time To"
              type="time"
              value={bookingForm.time_to}
              onChange={(e) => setBookingForm({ ...bookingForm, time_to: e.target.value })}
              required
            />
          </div>
          <GlossyTextarea
            label="Notes"
            rows={2}
            placeholder="Optional project notes or agenda..."
            value={bookingForm.additional_message}
            onChange={(e) => setBookingForm({ ...bookingForm, additional_message: e.target.value })}
          />
          <GlossyButton type="submit" className="w-full">
            Confirm Booking Request
          </GlossyButton>
        </form>
      </BottomSheetModal>
    </div>
  );
}
