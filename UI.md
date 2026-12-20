# Frontend and UI Design Specification (Portfolio V2)

This document defines the visual design system, responsive behavior, and page-by-page user interface architecture for Portfolio V2. The frontend is built with React, Next.js App Router, strict TypeScript, Tailwind CSS, and Redux Toolkit (with RTK Query for the Custom Admin CRM). It carries forward the Modern Cyberpunk Dark Glassmorphism identity of Portfolio V1 while introducing standalone reading and learning experiences for the Blog and the Python-first Scientific, AI, and Physics LMS.

---

## 1. Foundational UI Principles

### 1.1 Backend-Driven Dynamic Interfaces

Every visible brand name, company or academy title, logo, favicon, section heading, button label, and navigation link is fetched dynamically from the central DRF backend through three dedicated settings models: CoreSiteSettings for the main portfolio, BlogSiteSettings for the standalone blog, and LMSSiteSettings for the LMS. Zero copy or branding is hardcoded in the frontend components.

### 1.2 Theme Scope and High-Readability Dark and Light Modes

The Main Portfolio landing page uses the signature Dark Glassmorphism theme exclusively without a light mode toggle. By contrast, the Dark Mode and Light Mode toggle is available across the Blog, LMS, and Custom Admin CRM pages using multi-level canvas, card, subtle inset, and nested tile surfaces calibrated separately for each mode.

In both Dark Mode and Light Mode on Blog, LMS, and Custom Admin CRM pages, background, multi-level surface, border, accent, and text colors are carefully paired to meet high-contrast readability standards (minimum WCAG AA 4.5:1 contrast for prose and code) with zero yellow or lemon tints. Users switch themes smoothly from the Blog, LMS, or CRM header, and their preference persists per application alongside defaults set in BlogSiteSettings and LMSSiteSettings.

### 1.3 Multi-Tab Hosting and Strict Zero-Leak Isolation

Blog and LMS previews live cleanly inside the main portfolio homepage. Clicking a preview card or portal button opens the Blog or LMS application in a new browser tab, whether hosted under combined paths (/blog, /lms) or dedicated subdomains.

Public interfaces, public navigation bars, footers, sitemaps, and regular learner accounts never render any link, button, or route hint pointing to Django Admin or the Custom Admin CRM. Regular users only ever see their personal profile, My Progress dashboard, saved bookmarks, and learning or reading tools. The Custom Admin panel exists solely behind an obscured, server-verified environment route accessible only to the superuser.

### 1.4 DRY Component Architecture

To keep the TypeScript and Tailwind CSS codebase lean and free of duplication, shared UI primitives live under a central design-system directory. Reusable components—including GlassCard, GlossyInput, GlossyTextarea, GlossySelect, GlossyButton, SliderCarousel, BottomSheetModal, ThreeDotMenu, LearnerReviewsGrid, ProgressBar, DataTable, ThemeToggle, AuthGateModal, BlogReferencesSection, BlogProfileModal, BlogShareModal, BlogPostStudio, and RichMediaRenderer—serve the Core, Blog, LMS, and Admin surfaces alike. On the Custom Admin side, a single metadata-driven changelist and form engine (paired with BlogPostStudio for articles and AdminGradingQueue for exams) powers all backend models dynamically instead of duplicating separate CRUD pages.

---

## 2. Design Tokens, Glassmorphism, Glossy Forms, and Motion

### 2.1 Color System and High-Contrast Mode Pairings (Blog and LMS)

| Role | Dark Mode (All Apps + Blog/LMS Dark) | Light Mode (Blog and LMS Only) | Readability and Usage Notes |
| :--- | :--- | :--- | :--- |
| Primary Accent | #f97316 / #fb923c (Luminous Orange) | #c2410c / #ea580c (Deep Burnt Orange) | High-contrast buttons, active tabs, and links on both dark and light canvases |
| Secondary Accent | #ec4899 / #f472b6 (Soft Pink) | #be185d / #db2777 (Rich Rose) | Gradient accents and secondary highlights |
| LMS Action Green | #10b981 / #34d399 (Bright Emerald) | #047857 / #04aa6d (Deep Forest Emerald) | Try It Yourself buttons, completion ticks, and Run buttons with crisp white text |
| Page Canvas Background | #090b10 (Midnight Obsidian) | #f8fafc (Soft Cool Off-White) | Calibrated base canvas avoiding pure black or blinding pure white glare |
| Card and Tutorial Surface | #121722 (Deep Charcoal Navy) | #ffffff (Pure Crisp White) | Cards, tutorial boxes, and sidebar panels with crisp elevation shadows in Light Mode |
| Subtle Callout and Code Surface | #1a2233 (Subtle Navy) | #f1f5f9 (Soft Slate Tint) | Subtle pills, input containers, note boxes, and secondary surfaces |
| Subtle Divider and Border | rgba(255, 255, 255, 0.14) | #cbd5e1 / #dbe3ee | Clean card outlines and section dividers in each mode |
| Primary Heading Text | #ffffff (Pure Crisp White) | #090b10 (Deep Ink Obsidian) | Strong headline contrast on both dark and light surfaces |
| Body Prose Text | #e2e8f0 (Cool Light Slate) | #111827 (Rich Charcoal Ink) | Optimal reading contrast for long articles and tutorials |
| Muted Metadata and Captions | #94a3b8 (Slate 400) | #475569 (Slate 600) | Timestamps, breadcrumbs, and captions tuned to stay clearly legible in Light Mode |
| Paid, Lock, and Certificate Accent | #818cf8 (Soft Indigo) | #4338ca (Deep Indigo) | Paid tiers, locks, certificate credentials, pending reviews, and rating stars in warm coral orange (#f97316), avoiding yellow or amber |
| Danger / Conflict | #fb7185 / #ef4444 | #be123c / #dc2626 | Error alerts, wrong-option explanations, and cancel controls |

### 2.2 Fluid Typography System

All font sizes scale smoothly using responsive CSS clamp rules and Tailwind scales so text fits naturally from 320px phones up to 1536px widescreens without awkward wrapping:

| Text Role | Font Family | Fluid Scale (Mobile to Desktop) | Purpose |
| :--- | :--- | :--- | :--- |
| Display / Hero | Outfit / Roboto / Raleway | 1.875rem to 3.25rem | Hero greeting and landing headlines |
| Section Headings | Outfit / Roboto | 1.5rem to 2.25rem | Section titles and Blog or LMS banners |
| Editorial Prose | Raleway / Roboto / Inter | 0.95rem to 1.0625rem | Article paragraphs and LMS lesson explanations |
| Brand Signature | Dancing Script | 1.25rem to 1.875rem | Navbar brand text |
| UI Controls | Outfit | 0.875rem to 1rem | Buttons, form labels, pills, card titles |
| Code and Playground | JetBrains Mono / Fira Code | 0.8125rem to 0.9375rem | Python code boxes, playground editor, blog code blocks |

### 2.3 Glass-Morphism, Glossy Input Forms, and Subtle Animations

1. Glass-Morphism Surfaces: Cards, navigation bars, modals, and drawers use semi-transparent backgrounds paired with backdrop blur (16px to 24px), crisp 1px translucent borders, and subtle top-edge light highlights. Ambient gradient orbs sit softly behind sections for visual depth.
2. Glossy Input Forms: All interactive forms—including Email Login and Registration, Service Booking, Client Reviews, Contact Inquiries, Search Bars, Access-Code Checkout, and Admin CRM Forms—feature a polished glossy finish. Inputs combine translucent glass surfaces with a subtle top inset sheen, rounded corners, glowing orange-to-pink gradient focus rings, animated inline labels or icons, smooth validation badges, and glossy gradient submit buttons with hover light-sweep transitions.
3. Subtle Motion: Lightweight CSS transitions and Framer Motion (respecting user reduced-motion preferences) provide staggered scroll-reveal card entrances, gentle hover elevation, sliding active-navigation indicators, and animated hero typewriter skills.

---

## 3. Main Portfolio Landing Page (Core App)

The main portfolio landing page is publicly open without login and uses Next.js Server-Side Rendering (SSR) with dynamic metadata and Schema.org JSON-LD for strong search engine ranking.

### 3.1 Contemporary Navigation

The sticky glassmorphic top bar displays the dynamic brand signature on the left (using CoreSiteSettings nav_name in Dancing Script with gradient styling) and right-aligned navigation links (Home, About, Experience, Expertise, Projects, Services, Blog, LMS, Contact) enhanced with active scroll-spy underlines, without any Sign In button on the main portfolio header. Blog and LMS links open in new browser tabs without external arrow clutter. A thin top scroll-progress hairline and a mobile hamburger drawer complete the navigation experience, enclosed within a unified 1680px container using consistent 47px mobile, 63px tablet, and 79px desktop horizontal padding matching the original portfolio layout.

### 3.2 Unified Portfolio Sections

Every section renders sequentially inside unified portfolio-section-band and portfolio-dark-band wrappers with identical card surfaces and typography:

1. Hero Section: Combines the signature portfolio-section-band background with the original hero composition—the wide-tracked "Welcome to My World" greeting, two-line "Hi, I'm" and gradient-name display title, bordered glass typewriter skill box, bordered glass bio card, circular social platform buttons, glossy Hire Me, My Resume, Blog, and LMS action buttons, and a right-aligned gradient-bordered portrait.
2. About Me and My Expertise: Both sections share the same flat-heading structure where section subheadings sit directly outside the glass cards. About Me pairs Academic Background cards on the left with Mission and Vision on the right; My Expertise arranges Professional Trainings, Global Certifications, Technical Skills, and Core Stack and Tooling using clean unnested cards directly beneath each heading.
3. Featured Projects Slider: Showcases project cover images inside a swipe-friendly carousel. Hovering over a project card image reveals strictly two action buttons—Live Demo (live_link) and GitHub (repo_link)—opening the hosted demo and source repository in new tabs (with mobile action buttons directly visible below the description), while tech-stack pills and an optional Gallery modal trigger sit cleanly along the card footer.
4. Services and Glossy Booking Modal: Clicking Book Now on a service card opens a frosted-glass modal with glossy date, time, and contact inputs that submit asynchronously with instant toast feedback.
5. Homepage Blog Preview Slider: Displays featured articles with instant glossy search, pagination controls, engagement counters, and a button opening My Blog in a new tab.
6. Homepage LMS Preview and Live Python Teaser: Features featured Free, Hybrid, and Paid Python, ML, and Physics courses paired with an interactive Python code snippet teaser where visitors can click Run Code right on the homepage or launch Learn with Sandwip in a new tab.
7. Contact Section and Footer: The left card displays the dynamic subheading, message, and the bundled lottie-web contact animation (/animations/contact-lottie.json) on a transparent backdrop (without extra inbox badges); the right card houses the glossy Contact With Me form, followed by the minimalist social footer.
8. Learners' Review Grid: Displays approved learner testimonials in a fixed 3-column desktop grid (LearnerReviewsGrid) with uniform column widths and dynamic per-card heights based on comment length. Each card places a compact quote icon (12px) and full comment text at the top, followed by 5-star ratings, circular avatar, reviewer name, and profession/location at the bottom (showing only approved reviews without LMS redirect badges or public review creation buttons on the portfolio homepage).

---

## 4. Standalone Blog Application (New Tab)

### 4.1 Blog Landing, Passwordless Gate, and Reader Profile

Opening My Blog in a new tab presents a distraction-free magazine layout inside `.blog-shell` driven by BlogSiteSettings, adopting the clean LMS Color Combination (`#05080a` -> `#0a1014` -> `#111a21` with `#00e58f` Mint-Emerald and `#ff2e63` Crimson accents in Dark Mode; `#f4f7f9` -> `#ffffff` -> `#edf2f6` with `#059669` Deep Emerald and `#e11d48` Crimson accents plus sharp slate text `#090d16`/`#1e293b`/`#334155` in Light Mode) while preserving My Blog's magazine typography and structure. The sticky header provides publication branding linking to blog home, a Saved Articles filter button, Dark/Light theme toggle, and—when signed in—an oval/round Reader Avatar and Name dropdown button opening a concise slide-over Profile Drawer containing quick stats, Saved Bookmarks, Reading History & Likes, Edit Profile, and Log out at the bottom (with no standalone logout icon on the header bar and no Back to Portfolio link).

Readers authenticate smoothly without a password by entering only their Username and Email Address through the frosted-glass Continue Reading prompt. Clicking their header avatar opens BlogProfileModal, where Username and Email remain strictly read-only while readers can upload a profile photo, update basic info (Profession, Location, Interested Topics, Short Bio), view reading stats (Articles Read, Bookmarks, Liked, Comments), manage Bookmarked articles, and inspect Liked or Recently Read history.

When require_login_for_access is active, SSR still renders the SEO-friendly article title, cover image, metadata, and opening one to two paragraphs for search engines while locking full reading and interactive features behind the passwordless Username and Email gate.

### 4.2 Editorial Article Reader, Share Box, Action Bar, and Comments

The article reading view prioritizes legibility and visual polish:

1. Reading Progress and Width: A thin gradient reading-progress bar tracks scroll depth at the top of the viewport, while the main article column honors the configured reading width (narrow 720px, standard 820px, or wide 960px).
2. Balanced Paragraph Pacing: Line height presets, paragraph spacing, optional drop-caps on the opening paragraph, and balanced paragraph lengths keep technical articles inviting to read.
3. Positioned Interleaved Screenshots and Images: Images and code screenshots attached via BlogPostImage render at exact paragraph slots according to their alignment mode: full_width for wide diagrams, center with italic captions, left_float or right_float alongside desktop prose (stacking cleanly on mobile), grid_2col or grid_4col for grouped screenshots, and carousel for swipeable step-by-step visuals.
4. Acknowledgements Footer, Uniform Action Bar, Share Modal, and Inline Comments: Large screens display a sticky Table of Contents outline, and the bottom of every article renders an Acknowledgements, Sources, and Copyright card with clickable resource links. Directly beneath sit compact, uniform-height (32px) action buttons—showing Like, Dislike, and total Read Count together on the left, and Share (opening BlogShareModal with link copying plus direct WhatsApp, Gmail, Facebook, LinkedIn, X/Twitter, and Telegram buttons), Bookmark, and superuser-only Print/PDF on the right. Below related posts, a slim single-line comment input pairs with an inline icon-based Send button on the same row and compact nested reply cards.

---

## 5. Standalone Python-First Scientific, AI, and Physics LMS (New Tab)

### 5.1 Streamlined Header and Subject Bar

The LMS header avoids unnecessary clutter—omitting References, Spaces, and App Upgrade links—while focusing cleanly on learning workflows:

1. Primary Header Bar: Displays LMSSiteSettings logo and academy name ("Learn with Sandwip"), Courses, Paid Courses, and Certificates full-width dropdown panels directly beneath the header row (without crowding navbar buttons, toggling on click or hover), left-aligned Search bar, Dark/Light theme toggle, and—once authenticated—Wishlist and Cart buttons (revealing their labels smoothly on hover) alongside an oval/circular Profile Avatar with right chevron opening a slide-over menu containing Dashboard, My Progress, Bookmarks, Certificates, Billing, Profile Edit, and Sign Out (omitting Back to Portfolio, standalone Playground links, and XP counters).
2. Scrollable Course Bar: Directly beneath the primary header sits a padded scrollable subject bar with rounded course pills, light hover tint, and calm sage-mint active selection highlight (`#d1fae5` Light / muted mint Dark, zero blue or yellow).
3. Email Authentication Gate and Public Open Reading: Open course overviews and free lesson reading work without registration, while quizzes, tests, continuation history, and in-lesson code runner tools require an authenticated learner account.

### 5.2 Course Catalog, Wishlist, Cart, Promo Codes, and Access-Code Checkout Modal

The LMS home page adopts a zero-outer-padding full-width layout (`px-0`) across header, body bands, and footer, implemented inside `.lms-shell` with a clean tactical neutral luminance ladder (`#05080a` -> `#0a1014` -> `#111a21` Dark Mode; `#f4f7f9` -> `#ffffff` -> `#edf2f6` Light Mode), hairline `1px` architectural borders, `8x8px` corner brackets (`.lws-card`), Mint-Emerald chamfered CTAs (`.lws-btn-chamfer`), and zero yellow:

1. Centered Architectural Hero, Framed Domain Module Preview, and 4-Column Stats Bar: Features a centered eyebrow and display headline above `.lws-hero-grid`, chamfered `Explore Courses` and sign-in/progress triggers (with zero direct standalone playground links), a live DB-driven course preview framed with domain Python snippet (Semiconductor Physics / Computational Modeling), and an anchored 4-column Open Courses / Certifications / AI & Physics Focus / Open Curriculum bar.
2. Open Curriculum Grid, Numbered Study Pathways Box, Core Disciplines Bento, Learners' Review, and 3-Column Footer: Paid-only courses stay strictly inside the header Paid Courses dropdown and Wishlist/Cart appear only after LMS sign-in; below the `.lws-card` open course grid sit a numbered (`01`–`04`) Learning Workflow box, a Research & Engineering Focus Bento highlighting Python, Machine Learning, Deep Learning, AI, Agentic AI, Semiconductor Physics, Nanotechnology, Modern Physics, Computational Physics, and Aviation Ground Operations Research, the `Learners' Review` 3-column masonry section, and a 3-column LMS footer.
3. LMS Wishlist Drawer and Page: Accessible from the LMS header and user menu, the Wishlist lists every saved course with fee indicators, active discount tags, one-click Move to Cart, and Remove buttons.
4. Glossy Add-to-Cart, Promo Code Breakdown, and Access-Code Checkout: Clicking Add to Cart or unlocking a locked Paid Course opens the Cart and Checkout flow with real-time Promo Code discount breakdown and instant Access Code redemption.

### 5.3 Course Navigation Pane and Main Content Workspace

Modeled directly after W3Schools' Python tutorial layout (`/python/default.asp`), using full viewport width with zero outer left and right padding across header, body, and footer, and zero horizontal gap between the left sidebar navigation pane and the right main tutorial column:

1. Zero-Gap Course Navigation Pane: A compact scrollable sidebar sits directly at the left edge adjacent to the main tutorial column with zero horizontal gap, listing Modules and sequential Topics as crisp rows highlighted in #04AA6D when active. Completed topics display green checkmarks, and unpurchased paid topics show an indigo lock icon.
2. Single-Container CMS Content Blocks (No Deep Div Nesting): Inside the main tutorial pane, discrete flat blocks—the Lesson Title, CMS-managed Subtitle, and top #04AA6D Previous/Next header card, Guest Mode callout strip (#d9eee1 in Light Mode), single-container Lesson prose div (with LaTeX equations and positioned code-screenshot or diagram LessonImage figures), backend-controlled LessonCodeExample blocks deciding cleanly per block between explanatory text (`text`), static snippet (`code`), or interactive playground (`playground` with bottom-left Try it Yourself button), per-exercise flat cards, bookmarks, and bottom Previous/Complete/Next bar—avoid deep nested div wrappers while keeping 8px border-radius and 10px block separation.
3. Inline Exercises, Explained Quizzes, and Dynamic Paid Exams: Free topic-end Exercises and Practice Quizzes appear inline inside bordered panels with #04AA6D Run and Submit buttons. Paid subscribers also access dynamic module and final Exams (with course-specific total marks, pass thresholds, and up to three unique-question retakes) supporting MCQ, live Python Coding tests, and Written analytical responses, along with a Mark Topic Completed button. For Final, Coding, and Written exams, the UI displays an indigo Pending Instructor Review status until the admin submits final marks, triggering automatic score calculation.

### 5.4 In-Lesson Interactive Code Runner (Authenticated Learners Only)

Interactive code execution lives exclusively inside curriculum lessons (`Try it Yourself` inside authenticated course topics—never exposed as a standalone unauthenticated link or unauthenticated runner). Its streamlined header provides only a `Language` dropdown (defaulting to `Python`) alongside `Reset` and `Run` controls cleanly paired with side-by-side Input and Output panels (no package chip bars or technical runtime labels).

### 5.5 Personal Profile, My Progress Dashboard, and Automatic Certificates

1. Personal Profile: Learners can edit their personal info, avatar (with cropper), profession, organization, and password.
2. My Progress Dashboard: Inspired by W3Schools Pathfinder my-progress, this dashboard displays every enrolled course with a clean linear completion percentage bar (0% to 100%), module-by-module exam scores, retake attempt counters (e.g., Attempt 1 of 3), manual review status badges, bookmarked topics, and Continue Learning shortcuts.
3. Automatic Certificates and Public Verification: Once 100 percent of course topics and tasks are completed and all final exams pass after manual review, the certificate page renders an automatically generated printable/PDF credential featuring the academy name, student name, topic and module percentage score breakdown, overall score, digital signature, official seal, and unique verification ID at /lms/verify/[code].

---

## 6. Custom Admin and CRM Panel (Hidden Secret Route, Dedicated Superuser Login)

Accessible exclusively through an independent hidden secret server-configured URL (separate from Django Admin's hidden URL) featuring its own dedicated Superuser Login page, the Custom Admin panel mirrors Django's default Admin Panel in a clean, natural React and Redux Toolkit interface (`crm-shell`) built on a single seamless page canvas (`#0b1017` in Dark Mode and `#f1f5f9` in Light Mode with zero split gradients or background orbs) and uniform card surfaces (`#121a24` Dark / `#ffffff` Light with `#192433` / `#e7eef5` metric tiles and high-contrast slate typography). Interactive cards, filters, and controls use `oklch(62.7% 0.194 149.214)` hover highlights alongside accessible per-application selected colors across both Dark and Light modes (`core` rose-berry `#e11d48`/`#be185d`, `blog` matching My Blog's `.blog-active` `#00e58f -> #0d9488` dark-ink / `#059669 -> #0f766e` light selection, and `lms` matching LMS's `#00e58f` dark-ink / `#059669` light-emerald selection, with zero yellow):

1. Top Admin Bar and Outbound App Launcher: Displays outbound Visit Portfolio, Visit Blog, and Visit LMS buttons so the owner can inspect live sites in new tabs, plus the real-time Notification Bell aggregating unread Service Bookings, Contact Messages, Reviews, Pending Exam Reviews, and Access Code Redemptions.
2. Organized Sequential Sidebar and On-Demand Activity History Explorer: Groups models cleanly under Dashboard Overview, Three Dedicated App Site Settings (Core, Blog, LMS), Core Portfolio and CRM, Blog CMS, and LMS Academy and Assessment, plus a dedicated sidebar `Activity History` button opening a full right-pane filter workspace to query logs on demand by date range (`date_from` to `date_to`), topic/app/model, and action type instead of auto-dumping logs on initial load.
3. Complete Changelist Engine: Provides live search, Year/Month/Day date-hierarchy drill-down, collapsible facet filters, column sorting, inline Quick Edit mode, cross-page bulk selection, a Cascade Deletion confirmation tree, CSV/JSON export, and Service Booking conflict alerts with one-click Accept/Cancel actions.
4. Full Add/Change Form Builder, Unified Blog Post Studio, Integrated Course Pricing/Promo Manager, and Exam Grading Console: Features collapsible fieldsets, auto-slug prepopulation, searchable ForeignKey/ManyToMany selectors with inline quick-add/edit popups, a dedicated split-screen Blog Post Studio (streamlined title/category/tag controls, visual toolbar with one-click screenshot and image insertion at the active paragraph and no code-editor clutter, live reader preview, Acknowledgements and Reference Links repeater, Draft and Publish buttons, and a collapsible Advanced Layout and SEO drawer), nested inline builders (including Skill Batch Entry, unified Course Fee and inline Promo Code Discount Percentage editors showing live post-discount fee calculations, and dynamic Course/Module/Topic/Exam/Question-Pool builders with per-question marks and wrong-option explanations), a dedicated Promo Codes and Cart/Wishlist monitor mirroring Django Admin, an Exam Manual Review Queue to grade written, coding, and final exam submissions (triggering automatic final score calculation and certificate issuance), standard Save / Save and add another / Save and continue editing / Delete controls, per-object History timelines, and Admin Change Password tools.

---

## 7. Mobile-First Multi-Level Web Responsiveness

Every page across Core, Blog, LMS, and the Custom Admin CRM is designed mobile-first from 320px smartphones upward:

1. Horizontal Gutters and Overflow Control: Core Portfolio, Blog, Personal Profile, and Portfolio CRM align inside a 1680px container using standardized 47px mobile, 63px tablet, and 79px desktop horizontal padding matching the original portfolio layout, whereas all LMS pages, the LMS header/sub-navbar, and the LMS footer use zero outer left/right padding (`px-0`) and zero horizontal gap between the tutorial sidebar and main content pane while KaTeX equations and wide tables scroll smoothly inside contained wrappers.
2. Touch Targets and Three-Dot Overflow Menus: Interactive controls maintain a minimum 44x44px tap area. On compact mobile screens, Wishlist and Cart icon counters remain cleanly accessible while secondary header links, card actions (share, wishlist, bookmark, copy link), LMS topic utilities, and Admin table row actions group cleanly into modern glossy Three-Dot overflow menus.
3. Bottom-Sheet Modals and Mobile Bottom Dock: Filters, auth prompts, booking forms, and three-dot action trays slide up as bottom sheets on mobile. On small screens, the LMS and Blog readers offer a compact bottom quick-action bar (Previous, Chapters Drawer, Run, More, Next) and the Python Playground switches to clean tabbed Editor and Output/Plot views.
4. Breakpoint Progression: Base mobile viewports (<640px) use single-column fluid layouts, 1-card swipe sliders, and stacked admin cards; tablets (640px–768px) expand to 2-column grids and paired form fields; laptops (1024px) activate desktop scroll-spy navbars, floated blog images, 3-column LMS workspaces, and side-by-side playgrounds; and desktop/ultra-wide screens (1280px–1536px+) expand to 4-column catalogs and balanced reading widths.
