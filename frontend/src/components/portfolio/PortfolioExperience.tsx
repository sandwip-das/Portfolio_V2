"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  Code2,
  ExternalLink,
  GraduationCap,
  Menu,
  MessageSquare,
  Play,
  Search,
  Star,
  ThumbsUp,
  User as UserIcon,
  X,
} from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { BottomSheetModal, SliderCarousel, ThreeDotMenu } from "@/components/ui/NavigationHelpers";
import { apiRequest } from "@/lib/clientApi";
import { resolveBlogTitle, resolveLMSTitle } from "@/lib/branding";
import type {
  BlogPostSummary,
  CoreBootstrapResponse,
  CourseSummary,
  ProjectItem,
  ServiceItem,
} from "@/lib/types";
import { setAuthModalOpen, setUser, useAppDispatch, useAppSelector } from "@/store/store";

export function PortfolioExperience({
  bootstrap,
  blogPosts,
  lmsCourses,
}: {
  bootstrap: CoreBootstrapResponse | null;
  blogPosts: BlogPostSummary[];
  lmsCourses: CourseSummary[];
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);

  const settings = bootstrap?.site_settings;
  const menus = bootstrap?.navbar_menus ?? [];

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [activeSection, setActiveSection] = useState("home");
  const [activeGallery, setActiveGallery] = useState<ProjectItem | null>(null);
  const [bookingService, setBookingService] = useState<ServiceItem | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [blogSearch, setBlogSearch] = useState("");

  // Hero typewriter role cycler
  const taglineParts = useMemo(() => {
    const raw = (settings?.hero_tagline || "Python Developer | Scientific Computing | ML & Physics")
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
    return raw.length ? raw : ["Python Developer"];
  }, [settings?.hero_tagline]);
  const [roleIdx, setRoleIdx] = useState(0);

  useEffect(() => {
    if (taglineParts.length <= 1) return;
    const timer = setInterval(() => setRoleIdx((i) => (i + 1) % taglineParts.length), 2800);
    return () => clearInterval(timer);
  }, [taglineParts.length]);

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

  const [reviewForm, setReviewForm] = useState({
    reviewer_name: "",
    reviewer_email: "",
    profession: "",
    location: "",
    rating: 5,
    comment: "",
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

    const sectionIds = ["home", "about", "experience", "expertise", "projects", "services", "reviews", "contact"];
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

  const handleSignOut = async () => {
    await apiRequest("/api/v1/auth/logout/", { method: "POST" });
    dispatch(setUser(null));
    showToast("Signed out cleanly.");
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
      showToast(res.data.detail || "Please check booking dates and time fields.");
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ detail?: string }>("/api/v1/core/reviews/", {
      method: "POST",
      body: JSON.stringify(reviewForm),
    });
    if (res.ok) {
      setReviewOpen(false);
      showToast(res.data.detail || "Review submitted for approval!");
    } else {
      showToast(res.data.detail || "Unable to submit review.");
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
      showToast(res.data.detail || "Failed to send message. Please check fields.");
    }
  };

  const handleRunTeaser = async () => {
    if (user) {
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

    // Browser WebAssembly Pyodide execution for public homepage visitors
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
    if (cleanBase.endsWith(defaultPrefix)) {
      return `${cleanBase}${subpath}`;
    }
    return `${cleanBase}${subpath}`;
  };

  const blogUrl = (subpath = "") => buildSubdomainUrl(settings?.blog_app_url, "/blog", subpath);
  const lmsUrl = (subpath = "") => buildSubdomainUrl(settings?.lms_app_url, "/lms", subpath);

  const filteredBlogPosts = blogPosts.filter(
    (p) =>
      !blogSearch.trim() ||
      p.title.toLowerCase().includes(blogSearch.toLowerCase()) ||
      p.excerpt.toLowerCase().includes(blogSearch.toLowerCase())
  );

  // Ordered sections dictionary driven by NavbarMenu
  const sectionNodes: Record<string, React.ReactNode> = {
    home: (
      <section key="home" id="home" className="relative grid items-center gap-8 overflow-hidden rounded-3xl pt-4 lg:grid-cols-12">
        {settings?.hero_bg_image && (
          <img
            src={settings.hero_bg_image}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 h-full w-full rounded-3xl object-cover opacity-15 blur-[1px]"
          />
        )}
        <div className="space-y-5 lg:col-span-7">
          <span className="inline-block rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-semibold text-orange-300">
            {settings?.hero_greeting || "Hello, I am"}
          </span>
          <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
            {settings?.hero_name || "Portfolio V2"}
          </h1>
          <p className="min-h-[28px] bg-gradient-to-r from-orange-400 to-pink-400 bg-clip-text text-lg font-semibold text-transparent transition-all sm:text-xl">
            {taglineParts[roleIdx]}
          </p>
          <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            {settings?.hero_description}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a href="#contact">
              <GlossyButton>{settings?.hero_primary_cta_text || "Hire Me"}</GlossyButton>
            </a>
            {settings?.resume_file && (
              <a href={settings.resume_file} target="_blank" rel="noopener noreferrer">
                <GlossyButton variant="secondary">{settings?.hero_secondary_cta_text || "My Resume"}</GlossyButton>
              </a>
            )}
            <a href={blogUrl("")} target="_blank" rel="noopener noreferrer">
              <GlossyButton variant="secondary">
                <BookOpen className="h-4 w-4 text-pink-400" />
                <span>{settings?.blog_preview_cta_text || "Explore Full Blog"}</span>
              </GlossyButton>
            </a>
            <a href={lmsUrl("")} target="_blank" rel="noopener noreferrer">
              <GlossyButton variant="emerald">
                <GraduationCap className="h-4 w-4" />
                <span>{settings?.lms_preview_cta_text || "Open Learning Portal"}</span>
              </GlossyButton>
            </a>
          </div>
        </div>

        <GlassCard className="flex flex-col items-center justify-center p-6 text-center lg:col-span-5">
          {settings?.hero_profile_image ? (
            <img
              src={settings.hero_profile_image}
              alt={settings.hero_name}
              className="h-64 w-64 rounded-full border-2 border-orange-400/40 object-cover shadow-2xl shadow-orange-500/20"
            />
          ) : (
            <div className="flex h-52 w-52 items-center justify-center rounded-full border border-orange-400/30 bg-gradient-to-br from-orange-500/20 to-pink-500/20">
              <Code2 className="h-20 w-20 text-orange-400" />
            </div>
          )}
          <p className="mt-4 text-xs font-medium text-slate-400">{settings?.brand_name}</p>
        </GlassCard>
      </section>
    ),
    about: (
      <section key="about" id="about" className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-white sm:text-3xl">{settings?.about_title || "About Me"}</h2>
          <p className="mt-1 text-sm font-medium text-orange-400">{settings?.about_who_am_i}</p>
        </div>
        {settings?.about_description && (
          <GlassCard>
            <p className="leading-relaxed text-slate-300">{settings.about_description}</p>
          </GlassCard>
        )}
        {(bootstrap?.academic_backgrounds.length ?? 0) > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {bootstrap!.academic_backgrounds.map((acad) => (
              <GlassCard key={acad.id} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {acad.institution_logo && (
                      <img src={acad.institution_logo} alt={acad.institution_name} className="h-6 w-6 rounded object-cover" />
                    )}
                    <p className="text-xs font-semibold text-orange-400">{acad.institution_name}</p>
                  </div>
                  {acad.institution_link && (
                    <a href={acad.institution_link} target="_blank" rel="noopener noreferrer" className="text-xs text-slate-400 hover:text-orange-400">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
                <h3 className="text-base font-bold text-white">{acad.degree_name}</h3>
                {acad.summary_text && <p className="text-sm text-slate-300">{acad.summary_text}</p>}
              </GlassCard>
            ))}
          </div>
        )}
      </section>
    ),
    experience:
      (bootstrap?.experiences.length ?? 0) > 0 ? (
        <section key="experience" id="experience" className="space-y-6">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">
            {settings?.experience_section_title || "Experience"}
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {bootstrap!.experiences.map((exp) => (
              <GlassCard key={exp.id} className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-orange-400">
                    {exp.company_logo ? (
                      <img src={exp.company_logo} alt={exp.company_name} className="h-5 w-5 rounded object-cover" />
                    ) : (
                      <Briefcase className="h-4 w-4" />
                    )}
                    {exp.company_name}
                  </span>
                  <span className="text-xs text-slate-400">
                    {exp.start_date} – {exp.is_current ? "Present" : exp.end_date}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white">{exp.designation}</h3>
                <p className="text-sm text-slate-300">{exp.description}</p>
              </GlassCard>
            ))}
          </div>
        </section>
      ) : null,
    expertise: (
      <section key="expertise" id="expertise" className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold text-white sm:text-3xl">
            {settings?.technical_skills_title || "Technical Expertise"}
          </h2>
          {settings?.technical_skills_description && (
            <p className="mt-1 text-sm text-slate-400">{settings.technical_skills_description}</p>
          )}
        </div>

        {featuredSkills.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {featuredSkills.map((fs) => (
              <div
                key={`feat_${fs.id}`}
                className="glass-surface rounded-xl px-4 py-2 text-xs font-bold text-white"
                style={{ borderColor: fs.technology?.dominant_color || "rgba(249,115,22,0.5)" }}
              >
                {fs.name}
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(bootstrap?.skill_categories ?? []).map((cat) => (
            <GlassCard key={cat.id} className="space-y-3">
              <h3 className="text-base font-bold text-orange-300">{cat.name}</h3>
              <div className="flex flex-wrap gap-2">
                {cat.skills.map((skill) => (
                  <span
                    key={skill.id}
                    className="rounded-lg border border-white/15 bg-slate-900/90 px-2.5 py-1 text-xs font-medium text-slate-200"
                  >
                    {skill.name}
                  </span>
                ))}
              </div>
            </GlassCard>
          ))}
        </div>

        {((bootstrap?.trainings.length ?? 0) > 0 || (bootstrap?.certifications.length ?? 0) > 0) && (
          <div className="grid gap-4 md:grid-cols-2">
            {[...(bootstrap?.trainings ?? []), ...(bootstrap?.certifications ?? [])].map((item) => (
              <GlassCard key={item.id} className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  {item.badge_image ? (
                    <img src={item.badge_image} alt={item.course_name} className="mt-0.5 h-8 w-8 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <Award className={`mt-1 h-5 w-5 shrink-0 ${item.record_type === "certification" ? "text-amber-400" : "text-emerald-400"}`} />
                  )}
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {item.record_type} • {item.delivery_mode}
                    </span>
                    <h4 className="font-semibold text-white">{item.course_name}</h4>
                    <p className="text-xs text-slate-400">{item.organization_name}</p>
                  </div>
                </div>
                {item.verification_link && (
                  <a
                    href={item.verification_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-orange-400 hover:underline"
                  >
                    Verify
                  </a>
                )}
              </GlassCard>
            ))}
          </div>
        )}
      </section>
    ),
    projects:
      (bootstrap?.projects.length ?? 0) > 0 ? (
        <section key="projects" id="projects" className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              {settings?.projects_section_title || "Featured Projects"}
            </h2>
            {settings?.projects_description && (
              <p className="mt-1 text-sm text-slate-400">{settings.projects_description}</p>
            )}
          </div>
          <SliderCarousel>
            {bootstrap!.projects.map((proj) => (
              <GlassCard key={proj.id} className="flex h-full flex-col justify-between space-y-4">
                <div className="space-y-3">
                  {proj.cover_image && (
                    <img src={proj.cover_image} alt={proj.title} className="h-44 w-full rounded-xl object-cover" />
                  )}
                  <h3 className="text-lg font-bold text-white">{proj.title}</h3>
                  <p className="line-clamp-3 text-sm text-slate-300">{proj.description}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {proj.technologies.map((t) => (
                      <span key={t.id} className="rounded-md bg-orange-500/15 px-2 py-0.5 text-[11px] font-medium text-orange-300">
                        {t.name}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  {proj.live_link && (
                    <a href={proj.live_link} target="_blank" rel="noopener noreferrer">
                      <GlossyButton className="px-3 py-1.5 text-xs">Live Demo</GlossyButton>
                    </a>
                  )}
                  {proj.repo_link && (
                    <a href={proj.repo_link} target="_blank" rel="noopener noreferrer">
                      <GlossyButton variant="secondary" className="px-3 py-1.5 text-xs">Code</GlossyButton>
                    </a>
                  )}
                  <GlossyButton variant="secondary" onClick={() => setActiveGallery(proj)} className="px-3 py-1.5 text-xs">
                    Gallery
                  </GlossyButton>
                </div>
              </GlassCard>
            ))}
          </SliderCarousel>
        </section>
      ) : null,
    services:
      (bootstrap?.services.length ?? 0) > 0 ? (
        <section key="services" id="services" className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-white sm:text-3xl">
              {settings?.services_section_title || "Services"}
            </h2>
            {settings?.services_description && (
              <p className="mt-1 text-sm text-slate-400">{settings.services_description}</p>
            )}
          </div>
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {bootstrap!.services.map((svc) => (
              <GlassCard key={svc.id} className="flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <h3 className="text-lg font-bold text-white">{svc.title}</h3>
                  <p className="text-sm text-slate-300">{svc.short_summary}</p>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {svc.features.map((f) => (
                      <li key={f.id}>• {f.feature_text}</li>
                    ))}
                  </ul>
                </div>
                <GlossyButton onClick={() => setBookingService(svc)} className="w-full">
                  Book Consultation
                </GlossyButton>
              </GlassCard>
            ))}
          </div>
        </section>
      ) : null,
    reviews: (
      <section key="reviews" id="reviews" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">
            {settings?.reviews_section_title || "Client Reviews"}
          </h2>
          <GlossyButton variant="secondary" onClick={() => setReviewOpen(true)}>
            Write a Review
          </GlossyButton>
        </div>
        {(bootstrap?.reviews.length ?? 0) > 0 && (
          <SliderCarousel autoPlayMs={4500}>
            {bootstrap!.reviews.map((rev) => (
              <GlassCard key={rev.id} className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 text-amber-400">
                    {Array.from({ length: rev.rating }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                  {rev.avatar_image && (
                    <img src={rev.avatar_image} alt={rev.reviewer_name} className="h-9 w-9 rounded-full border border-white/15 object-cover" />
                  )}
                </div>
                <p className="text-sm italic text-slate-200">&ldquo;{rev.comment}&rdquo;</p>
                <p className="text-xs font-semibold text-orange-300">
                  {rev.reviewer_name}
                  {rev.profession ? ` — ${rev.profession}` : ""}
                  {rev.location ? ` (${rev.location})` : ""}
                </p>
              </GlassCard>
            ))}
          </SliderCarousel>
        )}
      </section>
    ),
    contact: (
      <section key="contact" id="contact" className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <h2 className="text-2xl font-bold text-white sm:text-3xl">
            {settings?.contact_heading || "Get In Touch"}
          </h2>
          <p className="text-base font-medium text-orange-400">{settings?.contact_sub_heading}</p>
          <p className="text-sm text-slate-300">{settings?.contact_text}</p>
        </div>
        <GlassCard className="lg:col-span-7">
          <form onSubmit={handleContactSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <GlossyInput
                label="Your Name"
                value={contactForm.sender_name}
                onChange={(e) => setContactForm({ ...contactForm, sender_name: e.target.value })}
                required
              />
              <GlossyInput
                label="Email Address"
                type="email"
                value={contactForm.sender_email}
                onChange={(e) => setContactForm({ ...contactForm, sender_email: e.target.value })}
                required
              />
              <GlossyInput
                label="Phone"
                value={contactForm.sender_phone}
                onChange={(e) => setContactForm({ ...contactForm, sender_phone: e.target.value })}
              />
            </div>
            <GlossyInput
              label="Subject"
              value={contactForm.subject}
              onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
              required
            />
            <GlossyTextarea
              label="Message"
              rows={4}
              value={contactForm.message}
              onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
              required
            />
            <GlossyButton type="submit" className="w-full">
              Send Inquiry
            </GlossyButton>
          </form>
        </GlassCard>
      </section>
    ),
  };

  // Compute dynamic order from NavbarMenu, placing blog & lms previews right before contact
  const orderedIds = useMemo(() => {
    const validIds = menus
      .filter((m) => m.target_type === "section" && m.target_identifier in sectionNodes)
      .map((m) => m.target_identifier);
    for (const fallbackId of ["home", "about", "experience", "expertise", "projects", "services", "reviews", "contact"]) {
      if (!validIds.includes(fallbackId)) validIds.push(fallbackId);
    }
    return validIds;
  }, [menus]);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-slate-950 text-slate-100">
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-24 top-10 h-96 w-96 rounded-full bg-orange-500/15 blur-3xl" />
        <div className="absolute -right-24 bottom-20 h-96 w-96 rounded-full bg-pink-500/15 blur-3xl" />
      </div>

      <div className="fixed left-0 right-0 top-0 z-50 h-0.5 bg-transparent">
        <div
          className="h-full bg-gradient-to-r from-orange-500 via-pink-500 to-emerald-400 transition-all"
          style={{ width: `${scrollPct}%` }}
        />
      </div>

      <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/75 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 px-3 py-3 sm:px-4">
          <a href="#home" className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-orange-400">
            {settings?.logo && <img src={settings.logo} alt={settings.brand_name} className="h-8 w-8 rounded-lg object-cover" />}
            <span>{settings?.nav_name || "Portfolio"}</span>
          </a>

          <nav className="hidden items-center gap-1 lg:flex">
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
                  className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-medium transition ${
                    isActive
                      ? "bg-gradient-to-r from-orange-500/20 to-pink-500/20 text-orange-300 ring-1 ring-orange-400/40"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <span>{item.name}</span>
                  {item.open_in_new_tab && <ArrowUpRight className="h-3.5 w-3.5 text-orange-400" />}
                </a>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <ThreeDotMenu
                actions={[
                  { label: `My Profile (${user.username})`, onClick: () => (window.location.href = "/profile") },
                  { label: "LMS My Progress", onClick: () => window.open(lmsUrl("/my-progress"), "_blank") },
                  { label: "Saved Blogs", onClick: () => window.open(blogUrl("?saved=1"), "_blank") },
                  { label: "Sign Out", onClick: handleSignOut, danger: true },
                ]}
              />
            ) : (
              <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="px-4 py-2 text-xs">
                <UserIcon className="h-4 w-4" />
                <span>Sign In</span>
              </GlossyButton>
            )}
            <button
              type="button"
              aria-label="Toggle Menu"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-slate-900/95 px-4 py-3 lg:hidden">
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
                  className="flex min-h-[44px] items-center justify-between rounded-xl border border-white/10 px-3 text-sm text-slate-200"
                >
                  <span>{item.name}</span>
                  {item.open_in_new_tab && <ArrowUpRight className="h-3.5 w-3.5 text-orange-400" />}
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

      <main className="mx-auto w-full max-w-[1440px] space-y-16 px-3 py-8 sm:px-4">
        {orderedIds
          .filter((id) => id !== "contact")
          .map((id) => sectionNodes[id])}

        {/* BLOG PREVIEW SECTION WITH GLOSSY SEARCH */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">
                {resolveBlogTitle(settings?.blog_preview_title)}
              </h2>
              <p className="text-sm text-slate-400">{settings?.blog_preview_description}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  value={blogSearch}
                  onChange={(e) => setBlogSearch(e.target.value)}
                  placeholder="Filter preview articles..."
                  className="glossy-field min-h-[40px] rounded-xl pl-9 pr-3 text-xs"
                />
              </div>
              <a href={blogUrl("")} target="_blank" rel="noopener noreferrer">
                <GlossyButton>{settings?.blog_preview_cta_text || "Explore Full Blog"}</GlossyButton>
              </a>
            </div>
          </div>
          {filteredBlogPosts.length > 0 && (
            <SliderCarousel>
              {filteredBlogPosts.map((post) => (
                <a key={post.id} href={blogUrl(`/${post.slug}`)} target="_blank" rel="noopener noreferrer">
                  <GlassCard className="flex h-full flex-col justify-between space-y-3 transition hover:border-orange-400/50">
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-orange-400">{post.category?.name}</span>
                      <h3 className="text-base font-bold text-white">{post.title}</h3>
                      <p className="line-clamp-3 text-xs text-slate-300">{post.excerpt}</p>
                    </div>
                    <div className="flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-slate-400">
                      <span>{post.reading_time_minutes} min read</span>
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex items-center gap-1"><ThumbsUp className="h-3 w-3" /> {post.like_count}</span>
                        <span className="inline-flex items-center gap-1"><MessageSquare className="h-3 w-3" /> {post.comment_count}</span>
                      </div>
                    </div>
                  </GlassCard>
                </a>
              ))}
            </SliderCarousel>
          )}
          {filteredBlogPosts.length === 0 && blogSearch.trim() && (
            <p className="text-xs text-slate-400">No blog preview articles match &ldquo;{blogSearch}&rdquo;.</p>
          )}
        </section>

        {/* LMS PREVIEW & LIVE PYTHON TEASER */}
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-bold text-white sm:text-3xl">
                {resolveLMSTitle(settings?.lms_preview_title)}
              </h2>
              <p className="text-sm text-slate-400">{settings?.lms_preview_description}</p>
            </div>
            <a href={lmsUrl("")} target="_blank" rel="noopener noreferrer">
              <GlossyButton variant="emerald">{settings?.lms_preview_cta_text || "Open Learning Portal"}</GlossyButton>
            </a>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
              {lmsCourses.slice(0, 4).map((course) => (
                <a key={course.id} href={lmsUrl(`/courses/${course.slug}`)} target="_blank" rel="noopener noreferrer">
                  <GlassCard className="h-full space-y-2 transition hover:border-emerald-400/50">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-400">{course.short_nav_label}</span>
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px]">
                        {course.course_type === "free" ? "Free" : `${course.pricing.currency} ${course.pricing.final_fee}`}
                      </span>
                    </div>
                    <h3 className="font-bold text-white">{course.title}</h3>
                    <p className="line-clamp-2 text-xs text-slate-300">{course.short_description}</p>
                  </GlassCard>
                </a>
              ))}
            </div>

            <GlassCard className="space-y-3 lg:col-span-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase text-emerald-400">Live Python Scientific Teaser</span>
                <GlossyButton variant="emerald" onClick={handleRunTeaser} className="min-h-[36px] px-3 py-1.5 text-xs">
                  <Play className="h-3.5 w-3.5" />
                  <span>Run Snippet</span>
                </GlossyButton>
              </div>
              <textarea
                value={teaserCode}
                onChange={(e) => setTeaserCode(e.target.value)}
                rows={4}
                className="w-full rounded-xl border border-white/10 bg-slate-950 p-3 font-mono text-xs text-slate-200"
              />
              <pre className="rounded-xl bg-slate-950/90 p-3 font-mono text-xs text-emerald-300">{teaserOut}</pre>
            </GlassCard>
          </div>
        </section>

        {sectionNodes.contact}
      </main>

      <footer className="mt-16 border-t border-white/10 py-8 text-center text-xs text-slate-400">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-4 px-3 sm:px-4">
          <span>{settings?.footer_copyright || "Portfolio V2"}</span>
          <div className="flex gap-4">
            {(bootstrap?.social_links ?? []).map((s) => (
              <a key={s.id} href={s.profile_url} target="_blank" rel="noopener noreferrer" className="hover:text-orange-400">
                {s.platform_name}
              </a>
            ))}
          </div>
        </div>
      </footer>

      <BottomSheetModal open={Boolean(activeGallery)} onClose={() => setActiveGallery(null)} title={activeGallery?.title || ""}>
        {activeGallery && (
          <div className="space-y-4">
            <p className="text-sm text-slate-300">{activeGallery.description}</p>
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
        <form onSubmit={handleBookingSubmit} className="space-y-3.5">
          <GlossyInput
            label="Full Name"
            value={bookingForm.client_name}
            onChange={(e) => setBookingForm({ ...bookingForm, client_name: e.target.value })}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <GlossyInput
              label="Email"
              type="email"
              value={bookingForm.client_email}
              onChange={(e) => setBookingForm({ ...bookingForm, client_email: e.target.value })}
              required
            />
            <GlossyInput
              label="Phone"
              value={bookingForm.client_phone}
              onChange={(e) => setBookingForm({ ...bookingForm, client_phone: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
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
          <div className="grid grid-cols-2 gap-3">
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
            rows={3}
            value={bookingForm.additional_message}
            onChange={(e) => setBookingForm({ ...bookingForm, additional_message: e.target.value })}
          />
          <GlossyButton type="submit" className="w-full">
            Confirm Booking Request
          </GlossyButton>
        </form>
      </BottomSheetModal>

      <BottomSheetModal open={reviewOpen} onClose={() => setReviewOpen(false)} title="Submit a Client Review">
        <form onSubmit={handleReviewSubmit} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <GlossyInput
              label="Your Name"
              value={reviewForm.reviewer_name}
              onChange={(e) => setReviewForm({ ...reviewForm, reviewer_name: e.target.value })}
              required
            />
            <GlossyInput
              label="Email (Private)"
              type="email"
              value={reviewForm.reviewer_email}
              onChange={(e) => setReviewForm({ ...reviewForm, reviewer_email: e.target.value })}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <GlossyInput
              label="Profession"
              value={reviewForm.profession}
              onChange={(e) => setReviewForm({ ...reviewForm, profession: e.target.value })}
            />
            <GlossyInput
              label="Location"
              value={reviewForm.location}
              onChange={(e) => setReviewForm({ ...reviewForm, location: e.target.value })}
            />
          </div>
          <GlossyInput
            label="Rating (1-5)"
            type="number"
            min={1}
            max={5}
            value={reviewForm.rating}
            onChange={(e) => setReviewForm({ ...reviewForm, rating: Number(e.target.value) })}
            required
          />
          <GlossyTextarea
            label="Your Feedback"
            rows={4}
            value={reviewForm.comment}
            onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
            required
          />
          <GlossyButton type="submit" className="w-full">
            Submit Review
          </GlossyButton>
        </form>
      </BottomSheetModal>
    </div>
  );
}
