# System Architecture and Feature Specification (Portfolio V2)

This document outlines the complete functional design, system architecture, security model, SEO strategy, and implementation plan for Portfolio V2. The platform combines a personal portfolio, an independent editorial blog, and a Python-first scientific and physics Learning Management System under one central Django and Django REST Framework backend, paired with a React, Next.js, TypeScript, Tailwind CSS, and Redux Toolkit frontend.

---

## 1. Platform Vision and Architectural Principles

### 1.1 Three Independent Experiences, One Central Backend

Portfolio V2 separates responsibilities cleanly into three backend Django applications: core, blog, and lms. Each application exposes its own versioned REST API namespace and its own singleton Site Settings model. The four hosted surfaces—main portfolio (root domain), blog (blog subdomain), LMS (lms subdomain), and DRF backend (api subdomain)—all run on subdomains of the same root domain, enabling native cross-subdomain HttpOnly cookie sharing across separate backend and frontend servers.

### 1.2 Backend-Driven Dynamic Content

No brand names, company names, logos, section headings, button labels, project names, or layout preferences are hardcoded in the frontend. All UI text, branding, navigation items, and SEO metadata originate from the database and are managed exclusively by the site owner through the backend administration tools.

### 1.3 Public Portfolio and Email-Gated Learning and Reading

The main portfolio landing page is completely open to the public without requiring login, allowing visitors, clients, and recruiters to explore projects, skills, experience, services, reviews, and previews of the blog and LMS.

Clicking into a blog article or LMS course opens the standalone Blog or LMS application in a new browser tab. Unauthenticated visitors encountering those tabs are presented with a clean email login and registration prompt. Once authenticated via email, learners and readers gain full interactive access to articles, comments, bookmarks, course content, the Python code playground, exercises, quizzes, and progress tracking.

### 1.4 Zero-Leak Administration and Code Optimization

Public interfaces, public navigation bars, sitemaps, and unauthenticated APIs never contain any link, button, or reference to administrative routes. Regular users and learners only see their own profile, progress dashboard, and learning or reading tools. Administrative management is strictly isolated behind obscured, server-verified routes accessible only to the superuser account.

Both backend and frontend follow strict Don't Repeat Yourself (DRY) engineering standards. Shared base models, generic administrative ViewSets, shared TypeScript interfaces, reusable Tailwind UI primitives, and metadata-driven admin builders minimize code duplication across the codebase.

---

## 2. Two-Folder Dockerized Architecture for Separate-Server Deployment

### 2.1 Repository Separation

Because the backend and frontend are designed to be hosted on two independent servers, the repository is divided into two self-contained root folders:

1. Backend Folder (backend/): Contains the Django and DRF project, Gunicorn server configuration, Celery background worker, isolated Python scientific execution sandbox, and its own Dockerfile and environment configuration. It serves REST endpoints under /api/v1/core/, /api/v1/blog/, /api/v1/lms/, an obscured superuser admin API prefix, and a container healthcheck endpoint.
2. Frontend Folder (frontend/): Contains the Next.js App Router application written in strict TypeScript with Tailwind CSS and Redux Toolkit, packaged with its own standalone Node.js Dockerfile and environment file pointing to the backend API base URL.

### 2.2 Docker Compose Orchestration

From the very first step of implementation, root Docker Compose configurations orchestrate the backend container, frontend container, Redis cache, Celery worker, and a local PostgreSQL container alongside SQLite for development parity. Production compose templates allow the backend and frontend images to deploy independently on separate hosts.

---

## 3. Unified JWT Authentication and Cybersecurity Hardening

### 3.1 JWT Session Flow Across Applications

User authentication uses HS512-signed JSON Web Tokens via djangorestframework-simplejwt with token rotation and blacklisting on logout. Access and refresh tokens are further sealed inside authenticated Encrypt-then-MAC encrypted envelopes (pv2e1.*) using domain-separated HMAC-SHA256 keys before being stored in HttpOnly, Secure, SameSite=Lax cookies scoped to the shared root domain (COOKIE_DOMAIN) so a single sign-in works across subdomains without exposing claims or touching browser localStorage for credentials.

LMS learners and standard users can sign up and log in using email and password, six-digit email OTP verification via Gmail SMTP (delivered asynchronously via Redis and Celery with a five-minute expiration and five-attempt brute-force lockout), OTP-based password reset, or Google and Facebook OAuth. Whenever any user updates or resets their password—via Personal Profile, the OTP Reset flow, or the Portfolio CRM—they must provide their current password (when authenticated) alongside matching New Password and Confirm New Password fields, after which all previously issued refresh tokens are immediately revoked.

Blog readers authenticate effortlessly through a dedicated passwordless Blog-Only JWT flow requiring only a Username and Email Address (no password ever requested on My Blog). Issued access and refresh tokens embed a portal_scope claim set to blog_only and are preserved across token rotation. Dedicated DRF permission guards (IsStrictSuperuser, IsLMSPortalUser, and IsFullAccountUser) strictly isolate blog_only sessions so they cannot access LMS endpoints, Custom Admin APIs, account password changes, protected user profiles, or superuser-only features such as article Print/PDF.

### 3.2 Zero-Leak Role Isolation

1. Regular Users and Learners: Post-login flows keep them strictly within their personal profile, progress dashboard, blog reader, and LMS workspace. No backend or administrative URLs are bundled or displayed.
2. Superuser Account: Just as Django Admin sits behind a hidden server-configured URL, the React and Redux Custom Admin CRM lives at its own independent hidden secret route (CUSTOM_ADMIN_ROUTE) with a dedicated Superuser Login page. Authenticating there verifies superuser status on both Next.js server middleware and DRF permission guards. Unauthorized requests to administrative routes or APIs return 404 or 403 responses.

### 3.3 Attack Surface Protections

1. Cross-Site Scripting (XSS) and NUL/Bidi Stripping: All rich HTML, Markdown, and plain-text inputs across core, blog, and LMS forms are sanitized server-side (stripping scripts, event handlers, control bytes, and bidirectional override characters) before saving and rendering. Strict Content-Security-Policy headers restrict script execution, and encrypted HttpOnly cookies protect session tokens.
2. Cross-Site Request Forgery (CSRF), SQL Injection, and Input Hardening: State-changing cookie endpoints enforce CSRF validation, database queries rely strictly on parameterized Django ORM calls with type-validated filters, CSV exports neutralize formula-injection prefixes, and InputHardeningMiddleware rejects SQL injection query probes, path traversal sequences, and NUL bytes with HTTP 400 while attaching no-store cache headers on auth and admin endpoints.
3. Brute-Force Rate Limiting and OTP Lockout: DRF throttling backed by Redis enforces strict request limits on login attempts, OTP checks, password resets, contact and booking forms, and access-code redemption, while both signup OTP and password-reset OTP flows enforce a hard five-attempt wrong-guess lockout that immediately invalidates compromised codes.
4. Insecure Direct Object Reference (IDOR) Prevention: User-facing endpoints strictly scope records to the authenticated request user so no learner can read or modify another learner's profile, exam attempts, or certificates.
5. Answer-Key and Access-Code Protection: Correct quiz options, pre-submission wrong-answer explanations, automated coding test assertions, and raw access codes are stripped from learner API responses. Grading and code verification always execute on the server.
6. Isolated Python Sandbox: The Python playground executes learner code inside an isolated non-root container with network access disabled, read-only root filesystem, dropped Linux capabilities, and strict CPU, memory, and execution-time limits.
7. Secure Checkout, Promo Integrity, and Future Gateway Readiness: Promo codes are validated server-side for active status, course eligibility, expiry window, and remaining usage cap—course fees, discount percentages, and final payable amounts always compute on the backend rather than trusting client values. Access codes are stored as cryptographic hashes and redeemed alongside promo usage increments inside atomic database transactions with row locking. If an external payment gateway is added later, enrollment upgrades will verify server-side webhook signatures and idempotency keys rather than trusting client callbacks.
8. Security Headers and Upload Checks: Responses enforce HSTS, X-Content-Type-Options nosniff, and X-Frame-Options protections. File uploads validate MIME types and size limits, and paid video streams use time-limited signed URLs.

---

## 4. Dedicated Three-App Site Settings

Because each web application has its own visual interface and optional subdomain, three independent singleton settings models manage them from the backend:

1. Core Site Settings: Controls portfolio domain links (never storing admin routes), site title, brand name, navbar signature, logo, favicon, hero copy and portrait, resume file, section headings, homepage Blog and LMS preview copy, social icons, SEO metadata, and dynamic NavbarMenu ordering.
2. Blog Site Settings: Controls standalone blog domain URL, publication title, logo, hero banner copy, search placeholder, pagination count, default dark or light theme, default reading column width, default line height, default paragraph line-count guidance, email authentication gate behavior, and SEO metadata.
3. LMS Site Settings: Controls standalone LMS domain URL, academy name, logo, hero search banner copy, Courses dropdown and subject bar toggles, Wishlist and Cart/Promo toggles, default theme, active playground runtimes, preloaded scientific Python packages, KaTeX equation toggle, email authentication gate copy, certificate issuer details (name, title, signature, seal), default currency and checkout access-code instructions, and SEO metadata.

---

## 5. Dual Administration: Django Admin and Custom React + Redux CRM

### 5.1 Customized Django Admin

Models in Django Admin are grouped sequentially by business domain rather than alphabetically: Core Branding and Settings, Core Portfolio Showcase, Core Operations and Users, Blog Editorial CMS, and LMS Academy and Assessment. Nested inline editors manage multi-image galleries, skill items, blog post images, lesson diagrams, Python code examples, quiz questions, and course-linked promo codes (allowing course fees, promo codes, discount percentages, and calculated final fee previews to be edited together on the same screen).

### 5.2 Custom Admin CRM Panel (Full Django Admin Parity)

Built in React, TypeScript, Tailwind CSS, and Redux Toolkit (with RTK Query), the superuser-only Custom Admin panel mirrors every built-in and custom Django Admin facility in a cleaner, responsive interface:

1. Index and Recent Actions Log: Displays models grouped sequentially with live record counts, quick Add and Change links, and a Recent Actions feed backed by django_admin_log.
2. Complete Changelist Engine: Includes search bars, multi-column sorting, date-hierarchy drill-down (Year, Month, Day), collapsible facet filter sidebars, an inline Quick Edit mode, bulk selection across pages, a Cascade Deletion confirmation tree previewing related child objects, bulk publish/approve actions, and CSV or JSON export.
3. Full Add and Change Forms: Supports collapsible fieldsets, read-only audit fields, automatic slug generation from titles, searchable ForeignKey and ManyToMany selectors with inline quick-add and quick-edit popups, nested inline formsets, standard Save / Save and add another / Save and continue editing / Delete buttons, and per-object History timelines.
4. User and Password Administration: Provides user profile editing, group and permission dual-list assignment, activity tabs for blog and LMS records, and an admin password-reset modal.
5. Specialized Visual Tools: Includes decomposed Site Settings tabs, an outbound App Launcher (Visit Portfolio, Visit Blog, Visit LMS), a Service Booking conflict detector with one-click Accept and Cancel email triggers, a Skill Category comma-separated batch quick-adder, a unified Blog Post Studio (providing streamlined title, inline category/tag quick-creation, visual formatting without code-editor clutter, one-click screenshot and image insertion at the active paragraph, live split-screen preview, Acknowledgements and Reference Links builder, smart auto-author/auto-excerpt/auto-slug defaults, and a collapsible Advanced Layout and SEO drawer), automatic Project settings assignment and Live Demo / GitHub URL normalization with direct technology M2M saving, Visitor and Reader KPI headers, an LMS Curriculum Builder, an integrated Course Fee and Promo Code Manager (configuring course prices, promo discount percentages, validity dates, usage caps, and live net-fee calculations together with full Django Admin parity), and an Access Code Generator.

---

## 6. Core Portfolio Features

1. Unified Layout, Previous-Site Hero Composition, and Bundled Contact Animation: Preserves the dark glassmorphic portfolio-section-band background alongside the previous portfolio's "Welcome to My World" hero layout, typography, flat-heading About Me (Academic Background + Mission and Vision) and My Expertise blocks, right-aligned navbar menus without a public Sign In button, and a locally bundled lottie-web contact animation immune to third-party script CSP blocks.
2. Featured Projects with Dual Link Hover Actions: Each Project stores normalized Live Demo Link and GitHub Repository Link URLs from Django Admin or Custom Admin CRM. Hovering over a project card image reveals strictly the Live Demo and GitHub buttons opening the hosted deployment and repository in new tabs, alongside mobile links and an optional screenshot gallery modal.
3. Three-Column Dynamic Learners' Reviews Grid: Approved reviews display in a uniform 3-column desktop grid where cards share fixed column widths while expanding vertically per comment length, showing a compact quote mark and comment at the top and ratings plus reviewer profile info at the bottom (with review creation housed exclusively inside the LMS).
4. Glossy Booking Engine and Visitor Analytics: Contact inquiries and Service Bookings use glossy glassmorphic forms with overlap conflict checks, automated owner/client emails, admin notification alerts, and 3NF SiteVisitorTrack telemetry.

---

## 7. Standalone Blog Features

1. Unified Single-Screen Blog Studio and Smart Defaults: Authors create and publish articles from one streamlined studio screen with auto-assigned author, auto-generated URL slug, auto-calculated reading time, auto-generated excerpt when left blank, inline Category and Tag quick-add controls, and a collapsible Advanced Layout and SEO drawer.
2. Editorial Readability and Paragraph-Based Screenshot Placement: Authors configure reading column width, line height, paragraph spacing, drop caps, and automatic table of contents. Rather than writing code inside blog articles, code snapshots and technical illustrations are uploaded as images or screenshots directly at the cursor paragraph and positioned cleanly via BlogPostImage with full-width, centered, left-floated, right-floated, two-column grid, four-column grid, or carousel alignment.
3. Passwordless Reader Access, Profile & Activity, and Scoped Theme Toggle: Readers sign in using only Username and Email Address through an isolated blog_only JWT session. Pure blog readers gain a dedicated Reader Profile and Activity panel (/api/v1/blog/profile/) where Username and Email remain read-only while general details (profile photo, profession, location, interested topics, bio), reading counts, bookmarked posts, liked articles, and read history are displayed and updated. Dark Mode and Light Mode switching is provided exclusively on Blog and LMS pages.
4. Social Sharing, Compact Action Bar, Superuser Print/PDF, and Inline Comments: A dedicated Share modal generates a one-click copyable link with direct WhatsApp, Gmail, Facebook, LinkedIn, X/Twitter, and Telegram sharing. Uniform compact action buttons place Like, Dislike, and total Read Count together, keep Print/PDF visible exclusively to credential-authenticated superusers, and provide a compact single-line comment composer with inline icon submission, nested replies, reactions, and bookmarks.
5. Acknowledgements, References, and Copyright Credits: Every article supports an optional acknowledgement note and a structured list of typed sources (Reference, Original Source, Acknowledgement, Copyright Credit, and Resource Link) rendered cleanly in a dedicated footer card at the bottom of the blog post. The blog catalog launches clean without preloaded dummy posts so the owner controls all published content.

---

## 8. Python-First Scientific, AI, and Physics LMS Features

### 8.1 Focused Curriculum Scope

Rather than scattering attention across C, C++, or Java initially, the LMS focuses specifically on Core Python, Python scientific and machine learning libraries (NumPy, Pandas, Matplotlib, Seaborn, SciPy, Scikit-learn), Machine Learning and Deep Learning, and physics-integrated courses (Solid State Physics, Quantum Physics, Semiconductor Physics, and Computational Physics).

### 8.2 Structured Course Navigation and Authoring

Each course organizes into Modules and sub-menu Topics displayed in a persistent zero-gap Course Navigation Pane. Clicking any topic loads its content inside flat single-container blocks in the Main Content Pane—combining CMS-managed Titles and Subtitles, single-container rich text prose with KaTeX/LaTeX equations, positioned diagrams or code-screenshot images (LessonImage), YouTube-hosted video lectures, downloadable notes or notebooks, and CMS-typed content blocks (`text` explanation, static `code` snippet, or runnable `playground` with Try It Yourself launch).

### 8.3 Hybrid Python Scientific Playground

Every tutorial example includes a "Try it Yourself" button that opens the split-screen Python playground preloaded with that script. Using a hybrid execution architecture, lightweight Python, NumPy, Pandas, and Matplotlib scripts execute rapidly in the learner's browser via Pyodide WebAssembly, while heavier SciPy, Seaborn, Scikit-learn, deep learning, and computational physics workloads execute inside the isolated server-side Docker Python Scientific Sandbox—returning both console text output and inline Matplotlib or Seaborn charts. The playground uses a modular language-adapter design so scientific languages like Fortran or C++ can be enabled in the future for specialized physics workloads without restructuring the system.

### 8.4 Manual Free vs. Paid Access Control, Wishlist, Add-to-Cart, Promo Codes, and Access-Code Checkout

1. Manual Tier Control: Administrators assign free or paid access levels manually at the Course, Module, and Topic levels. Free users can read free topics, complete free exercises, and take free practice quizzes, while paid topics, graded exams, and certification remain locked.
2. LMS Wishlist: Whenever anyone visits the LMS URL or logs into the LMS, a prominent Wishlist option appears across the LMS navigation bar, course catalog cards, and course overview pages. Logged-in learners save courses to their persistent Wishlist (lms_wishlist) and can move saved courses directly to the Cart or remove them at any time. Unauthenticated visitors clicking the Wishlist control are prompted cleanly through the frosted-glass Email Sign-In gate so their Wishlist attaches securely to their account.
3. Add-to-Cart, Integrated Promo Codes, and Access-Code Checkout (No External Payment Gateway Initially): Learners can add paid or hybrid courses to their Cart (lms_cart_item) and apply an admin-configured Promo Code directly inside the Cart or Checkout card. The backend immediately calculates and presents the Original Course Fee, applied Promo Discount Percentage, Discount Amount, and Final Payable Fee together in one unified summary. Alongside that summary sits the Access Code verification field and payment contact instructions; entering a valid admin-generated Access Code unlocks full paid access immediately inside an atomic transaction and records the redemption, promo usage count, and fee snapshot. Both Django Admin and the Custom Admin CRM allow maintaining Course Fees and Promo Code discount percentages together on the Course form as well as in the dedicated Promo Codes view.

### 8.5 Free Exercises, Explained Quizzes, Paid Exams, Progress Dashboard, and Auto-Certificates

1. Free Exercises and Practice Quizzes: Every topic and module can offer fill-in-the-blank, code-fix, or Python problem-solving exercises plus practice quizzes free to all logged-in users. Quiz questions authored in the admin panel include per-option explanations clarifying why the correct answer works and why each wrong option is incorrect.
2. Dynamic Course and Exam Management with Retakes and Manual Review: Paid subscribers unlock topic, module, and final exams supporting MCQ, Python coding tests, and written analytical responses. For every course and exam, the administrator dynamically configures total marks, per-question mark weights, passing threshold, and question pools. Learners can retake a final exam up to three times, receiving a distinct, non-repeating set of questions on each attempt. Written exams, coding tests, and final exams enter manual review upon submission; once the administrator reviews the answers and submits final marks in the Custom Admin grading console, the backend automatically calculates percentages and pass/fail status.
3. 100% Completion Rule, Personal Profile, and My Progress Dashboard: Every learner has an editable profile and a W3Schools-style My Progress dashboard showing enrolled courses with linear percentage completion bars, module exam scores, retake attempt history, and bookmarked topics. To qualify for certification in a paid course, the learner must complete 100 percent of all course topics and required tasks and pass all graded exams.
4. Automatic Certificates: Once 100 percent topic/task completion and final manual exam grading pass, the system automatically generates a verifiable certificate showing topic and module percentage breakdowns alongside the overall score, accessible at a public verification URL.

---

## 9. Hybrid Next.js Server-Side Rendering (SSR), SEO, and Auth-Gate Balance

1. Hybrid SSR Preview + Email Gate for SEO Indexing: The main portfolio landing page renders fully via Next.js SSR. For the blog and LMS subdomains, server-side rendering outputs full SEO metadata, Open Graph and Twitter Cards, Schema.org JSON-LD (Person, BlogPosting, and Course schemas), article titles, cover images, and the opening 1 to 2 paragraphs (for Blog) as well as course syllabi, descriptions, and free topic titles (for LMS) so Google indexes every page effectively—while locking full article reading, comments, YouTube video lectures, the Python playground, exercises, and quizzes behind the frosted-glass Email Login Gate.
2. Sitemap, Robots, and Fresh V2 Database: Dynamic sitemap.ts indexes published public routes across subdomains, while robots.ts disallows API paths, private learner routes, and obscured admin routes. Portfolio V2 begins cleanly with a fresh database without migrating legacy V1 records.

---

## 10. Step-by-Step Implementation and Verification Plan

Development proceeds strictly one phase at a time upon owner approval, verifying every requirement after each step:

1. Step 1 — Two-Folder Scaffolding and Dockerization: Create backend/ and frontend/ directories, DRY common modules, Dockerfiles, and docker-compose.yml (SQLite dev, PostgreSQL, Redis, Celery). Verify container builds and healthchecks.
2. Step 2 — Backend Schemas, JWT Security, and Core APIs: Implement core, blog, and lms models, migrations on SQLite and PostgreSQL, HttpOnly JWT auth, OTP, OAuth, rate limiting, HTML sanitization, obscured Django Admin, and all DRF endpoints. Run automated API and security-leak tests.
3. Step 3 — Obscured Custom Admin CRM (React, TypeScript, Tailwind, Redux Toolkit): Implement full Django Admin parity, three Site Settings editors, Booking Conflict Resolver, Blog Image Position Previewer, LMS Curriculum Builder, unified Course Fee and Promo Code Manager, and Access Code Generator. Verify strict superuser-only enforcement.
4. Step 4 — SSR Portfolio and Standalone New-Tab Blog: Build the mobile-first glassmorphic portfolio with sliders, glossy forms, scroll-spy nav, SSR SEO tags, and the new-tab Blog app with email auth gate and paragraph image positioning. Verify zero admin exposure and full mobile responsiveness.
5. Step 5 — Python-First LMS, Wishlist, Cart with Promo Checkout, and Auto-Certificates: Build the streamlined LMS navbar (with Wishlist and Cart), Course Navigation Pane, KaTeX rendering, isolated Python scientific playground with plot output, free exercises/quizzes, Wishlist persistence, Cart and Promo Code discount checkout with Access Code verification, paid multi-format exams, My Progress dashboard, and automatic certificates. Execute full end-to-end Dockerized testing before separate-server deployment.
