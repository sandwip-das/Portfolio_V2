# Database Architecture and 3NF Schema Specification (Portfolio V2)

This document defines the normalized relational database architecture for Portfolio V2. All data for the Personal Portfolio, the Standalone Blog, and the Python-first Scientific, AI, and Physics LMS resides inside one centralized database managed by Django and Django REST Framework, organized cleanly across three business applications: core, blog, and lms.

---

## 1. Database Engine, Storage, and Portability Strategy

### 1.1 Dual-Engine Development and Production Setup

During initial development, SQLite runs locally for rapid schema iteration and testing. Alongside SQLite, a containerized PostgreSQL service runs inside Docker Compose to validate production migrations, constraints, and index behavior. In the production environment, PostgreSQL serves as the sole primary database engine.

All tables use standard Django ORM data types (big auto-increment primary keys, variable-length strings, text fields, booleans, decimals, dates, and timezone-aware timestamps) so migrations execute identically across both SQLite and PostgreSQL.

### 1.2 Separate-Server Isolation

The database connects exclusively to the containerized backend server. The Next.js frontend runs on an independent server and communicates solely over authenticated REST API endpoints.

### 1.3 Media, Video, and Redis Cache Storage

Uploaded images, brand logos, project screenshots, lesson diagrams, downloadable documents, and generated certificate files are stored on Cloudinary CDN or compatible cloud object storage, with only the asset paths or URLs stored in the database. Redis handles temporary six-digit OTP codes, brute-force rate-limiting counters, and the Celery background job queue.

---

## 2. Third Normal Form (3NF) Normalization Rules

Every table in this schema strictly satisfies First, Second, and Third Normal Form:

1. First Normal Form (1NF — Atomic Columns and No Repeating Groups): Repeating column groups and comma-separated lists from Portfolio V1 have been eliminated. Social links move out of site settings into core_social_link. Project tech stacks move out of comma-separated text into core_technology and core_project_technology. Service bullet features move into core_service_feature. Quiz options and per-option explanations move into lms_question_option. Python playground libraries move into lms_python_library and lms_example_library.
2. Second Normal Form (2NF — Full Functional Dependency): Every non-key attribute in composite or junction tables depends on the entire key. Junction tables carry only the foreign keys and relationship metadata.
3. Third Normal Form (3NF — Zero Transitive Dependencies): Redundant snapshot columns that depend on another non-key attribute have been removed. Visitor tracking tables (core_site_visitor_track and blog_view_track) no longer duplicate name, email, or phone alongside user_id; those values resolve cleanly through core_user and core_user_profile. Cart items and wishlists reference user_id and course_id (with nullable promo_code_id on lms_cart_item) so course titles and mutable fee calculations remain normalized without duplicate columns. Code redemptions link directly to enrollment_id rather than duplicating user_id and course_id, recording optional checkout fee snapshots strictly for historical financial auditability. Certificate recipient names and module breakdowns resolve through user_id and lms_certificate_module_score.

---

## 3. Shared Abstract Base Models (DRY Inheritance)

To avoid duplicating common fields in application code while keeping database tables cleanly separated, models inherit from abstract classes in backend/apps/common/models.py:

1. TimeStampedAuditModel: Adds created_at, updated_at, created_by, and updated_by to business tables.
2. SingletonModel: Enforces a single configuration row (id equals 1) for core_site_settings, blog_site_settings, and lms_site_settings.
3. PositionedImageModel: Provides shared fields (image, caption, alt_text, insert_after_paragraph, position_alignment, display_size, order) inherited by blog_post_image and lms_lesson_image.

---

## 4. Core Application Tables

### core_user

Central user identity shared across the portfolio, blog, LMS, and superuser administration. Email is unique and tracks portal access flags separately for My Blog and Learn with Sandwip isolation.

Fields: id (PK), username (unique), email (unique), password, first_name, last_name, has_blog_access, has_lms_access, is_superuser, is_staff, is_active, date_joined, last_login

Indexes: Unique index on email, unique index on username, index on (is_active, is_superuser).

### core_user_profile

Personal profile details in a strict one-to-one relationship with core_user.

Fields: id (PK), user_id (FK to core_user, unique), profile_picture, contact_number, profession, organization, interest_field, highest_degree, location, bio, created_at, updated_at

Indexes: Unique index on user_id.

### core_pending_registration

Temporary staging table for email signups awaiting six-digit OTP confirmation.

Fields: id (PK), username, email, password_hash, full_name, profile_picture, verification_token (unique), otp_code_hash, portal, expires_at, created_at

Indexes: Unique index on verification_token, index on (email, expires_at).

### core_site_settings

Singleton configuration controlling all public portfolio branding, domain links, hero copy (defaulting hero_greeting to "Welcome to My World"), section headings, preview blocks, and SEO metadata. Administrative paths are never stored here.

Fields: id (PK, always 1), app_base_url, blog_app_url, lms_app_url, is_publicly_accessible, site_title, brand_name, nav_name, logo, favicon, hero_greeting, hero_name, hero_tagline, hero_description, hero_primary_cta_text, hero_secondary_cta_text, hero_bg_image, hero_profile_image, resume_file, about_title, about_who_am_i, about_description, experience_section_title, technical_skills_title, technical_skills_description, projects_section_title, projects_description, services_section_title, services_description, reviews_section_title, blog_preview_title, blog_preview_description, blog_preview_cta_text, lms_preview_title, lms_preview_description, lms_preview_cta_text, contact_heading, contact_sub_heading, contact_text, footer_copyright, seo_meta_description, seo_keywords, seo_og_image, ui_config_json, updated_at, updated_by

### core_social_link

Normalized social channels linked to core_site_settings, replacing repeated per-platform columns.

Fields: id (PK), settings_id (FK to core_site_settings), platform_name, profile_url, icon_image, icon_class, display_order, is_active, created_at, updated_at

Indexes: Composite index on (settings_id, is_active, display_order).

### core_navbar_menu

Controls dynamic header links and the vertical section order on the main portfolio landing page.

Fields: id (PK), settings_id (FK to core_site_settings), name, target_type, target_identifier, open_in_new_tab, is_visible, display_order, created_at, updated_at

Indexes: Composite index on (settings_id, is_visible, display_order).

### core_academic_background

Stores educational credentials shown in the About section.

Fields: id (PK), settings_id (FK to core_site_settings), institution_name, institution_logo, degree_name, institution_link, summary_text, display_order, created_at, updated_at

Indexes: Composite index on (settings_id, display_order).

### core_experience

Stores career history and employment milestones.

Fields: id (PK), settings_id (FK to core_site_settings), company_name, company_logo, designation, start_date, end_date, is_current, description, created_at, updated_at

Indexes: Composite index on (is_current, start_date).

### core_technology

Normalized catalog of technologies, frameworks, and tools referenced by projects and visual skill cards.

Fields: id (PK), name (unique), slug (unique), icon_image, icon_class, dominant_color, created_at, updated_at

Indexes: Unique index on slug, unique index on name.

### core_skill_category

Groups technical skills into logical headings such as Backend, Data Science, or DevOps.

Fields: id (PK), settings_id (FK to core_site_settings), name, display_order, created_at, updated_at

Indexes: Composite index on (settings_id, display_order).

### core_skill_item

Individual skill entries belonging to a category, optionally linked to a technology icon record.

Fields: id (PK), category_id (FK to core_skill_category), technology_id (FK to core_technology, nullable), name, display_order, is_featured_card, created_at, updated_at

Indexes: Composite index on (category_id, display_order), index on is_featured_card.

### core_professional_training

Stores both professional trainings and global certifications distinguished by record_type.

Fields: id (PK), settings_id (FK to core_site_settings), record_type (training or certification), course_name, organization_name, delivery_mode (online or offline), badge_image, verification_link, display_order, created_at, updated_at

Indexes: Composite index on (record_type, display_order).

### core_project

Featured portfolio projects displayed in the showcase slider, normalizing live_link (Live Demo URL) and repo_link (GitHub Repository URL) on save and presenting both links on card image hover.

Fields: id (PK), settings_id (FK to core_site_settings), title, slug (unique), description, cover_image, live_link, repo_link, is_featured, display_order, created_at, updated_at

Indexes: Unique index on slug, composite index on (is_featured, display_order).

### core_project_technology

Normalized many-to-many bridge linking projects to core_technology records in 1NF/3NF.

Fields: id (PK), project_id (FK to core_project), technology_id (FK to core_technology)

Indexes: Unique composite index on (project_id, technology_id).

### core_project_image

Additional gallery screenshots attached to a portfolio project.

Fields: id (PK), project_id (FK to core_project), image, caption, display_order, created_at

Indexes: Composite index on (project_id, display_order).

### core_service

Consulting and engineering services available for client booking.

Fields: id (PK), settings_id (FK to core_site_settings), title, icon_class, short_summary, display_order, is_active, created_at, updated_at

Indexes: Composite index on (is_active, display_order).

### core_service_feature

Normalized feature bullet items belonging to a service, replacing newline-delimited blobs.

Fields: id (PK), service_id (FK to core_service), feature_text, display_order

Indexes: Composite index on (service_id, display_order).

### core_service_booking

Stores client appointment requests submitted through the glossy booking modal.

Fields: id (PK), service_id (FK to core_service), user_id (FK to core_user, nullable), client_name, client_email, client_phone, date_from, date_to, time_from, time_to, additional_message, status (pending, accepted, or cancelled), is_read, created_at, updated_at

Indexes: Composite index on (service_id, date_from, date_to, status) for conflict detection, composite index on (is_read, created_at), index on status.

### core_review

Client testimonials moderated by the site owner prior to public display.

Fields: id (PK), user_id (FK to core_user, nullable), reviewer_name, reviewer_email, profession, location, avatar_image, rating, comment, is_approved, is_read, created_at, updated_at

Indexes: Composite index on (is_approved, created_at), index on is_read.

### core_contact_message

Inquiries submitted through the portfolio contact form.

Fields: id (PK), sender_name, sender_email, sender_phone, subject, message, is_read, created_at

Indexes: Composite index on (is_read, created_at).

### core_site_visitor_track

Tracks website visitor sessions without duplicating user profile columns.

Fields: id (PK), user_id (FK to core_user, nullable), ip_address, user_agent, browsing_source, visited_path, session_key, visited_at, last_activity

Indexes: Composite index on (session_key, last_activity), index on visited_at, index on visited_path, index on ip_address.

### django_admin_log and token_blacklist Tables

Django's django_admin_log (id, action_time, user_id, content_type_id, object_id, object_repr, action_flag, change_message) records every administrative addition, change, and deletion. SimpleJWT's token_blacklist_outstandingtoken and token_blacklist_blacklistedtoken track issued refresh tokens and revocations.

---

## 5. Blog Application Tables

### blog_site_settings

Singleton configuration controlling the standalone blog domain, branding, reading theme, typography defaults, email login gate, and SEO tags.

Fields: id (PK, always 1), app_base_url, custom_domain, portfolio_home_url, blog_title, brand_name, logo, favicon, hero_heading, hero_subtitle, search_placeholder, posts_per_page, default_theme, allow_theme_toggle, default_reading_width, default_line_height, default_max_lines_per_paragraph, require_login_for_access, require_login_for_full_article, auth_gate_heading, auth_gate_message, back_to_portfolio_label, footer_text, seo_meta_description, seo_og_image, ui_config_json, updated_at, updated_by

### blog_category

Primary taxonomy for organizing blog articles.

Fields: id (PK), name (unique), slug (unique), description, badge_color, display_order, is_active, created_at, updated_at

Indexes: Unique index on slug, composite index on (is_active, display_order).

### blog_tag

Topic tags for granular filtering and search discovery.

Fields: id (PK), name (unique), slug (unique)

Indexes: Unique index on slug.

### blog_post

Stores editorial articles along with per-post layout, paragraph pacing controls, and optional acknowledgement notes. Slug, reading time, and excerpt auto-populate cleanly when omitted.

Fields: id (PK), author_id (FK to core_user), category_id (FK to blog_category), title, slug (unique), cover_image, excerpt, content, reading_time_minutes, reading_width, line_height_preset, paragraph_spacing, target_lines_per_paragraph, enable_drop_cap, show_table_of_contents, status (draft, published, or archived), is_featured_on_home, acknowledgement_note, seo_meta_description, published_at, created_at, updated_at

Indexes: Unique index on slug, composite index on (status, published_at), composite index on (category_id, status, published_at), composite index on (is_featured_on_home, status).

### blog_post_tag

Bridge table connecting blog_post and blog_tag.

Fields: id (PK), post_id (FK to blog_post), tag_id (FK to blog_tag)

Indexes: Unique composite index on (post_id, tag_id).

### blog_post_image

Positioned article images and code screenshots interleaved between paragraphs according to alignment and size settings.

Fields: id (PK), post_id (FK to blog_post), image, caption, alt_text, insert_after_paragraph, position_alignment (full_width, center, left_float, right_float, grid_2col, grid_4col, or carousel), display_size (small, medium, large, or full), rounded_corners, display_order, created_at

Indexes: Composite index on (post_id, insert_after_paragraph, display_order).

### blog_post_reference

Footer acknowledgements, copyright attributions, original sources, and external resource links associated with a blog post in 3NF.

Fields: id (PK), post_id (FK to blog_post), title, url, reference_type (reference, source, acknowledgement, copyright, or resource), note, display_order, created_at

Indexes: Composite index on (post_id, display_order).

### blog_comment

Nested reader comments supporting unlimited reply depth via parent_id.

Fields: id (PK), post_id (FK to blog_post), user_id (FK to core_user), parent_id (FK to blog_comment, nullable), content, is_edited, created_at, updated_at

Indexes: Composite index on (post_id, parent_id, created_at), index on user_id.

### blog_reaction

Single like or dislike reaction per user per blog post.

Fields: id (PK), post_id (FK to blog_post), user_id (FK to core_user), reaction_type (like or dislike), created_at

Indexes: Unique composite index on (post_id, user_id).

### blog_comment_reaction

Single like or dislike reaction per user per comment.

Fields: id (PK), comment_id (FK to blog_comment), user_id (FK to core_user), reaction_type (like or dislike), created_at

Indexes: Unique composite index on (comment_id, user_id).

### blog_bookmark

Saved articles per reader.

Fields: id (PK), user_id (FK to core_user), post_id (FK to blog_post), created_at

Indexes: Unique composite index on (user_id, post_id).

### blog_view_track

Reader analytics log without duplicating user profile fields.

Fields: id (PK), post_id (FK to blog_post), user_id (FK to core_user, nullable), ip_address, user_agent, browsing_source, created_at

Indexes: Composite index on (post_id, created_at), index on user_id.

---

## 6. LMS Application Tables (Python-First Scientific, AI, and Physics)

### lms_site_settings

Singleton configuration controlling the standalone LMS domain, academy branding, email authentication gate, streamlined navigation toggles, LaTeX math rendering, checkout instructions, and certificate issuer metadata.

Fields: id (PK, always 1), app_base_url, custom_domain, portfolio_home_url, require_login_for_access, auth_gate_heading, auth_gate_message, lms_title, academy_name, logo, favicon, hero_heading, hero_subtitle, search_placeholder, show_courses_dropdown, show_tech_topbar, enable_wishlist, enable_cart_and_promo, default_theme, allow_theme_toggle, enable_code_playground, enable_latex_math, enable_xp_and_streak, certificate_issuer_name, certificate_issuer_title, certificate_signature_image, certificate_seal_image, default_currency, checkout_code_instructions_text, back_to_portfolio_label, footer_text, seo_meta_description, seo_og_image, ui_config_json, updated_at, updated_by

### lms_programming_language

Normalized registry of supported playground languages. Initially only Python is active; future scientific languages such as Fortran or C++ can be enabled without schema changes.

Fields: id (PK), name (unique), slug (unique), runtime_identifier, is_active, is_default, display_order

Indexes: Unique index on slug, index on (is_active, display_order).

### lms_python_library

Normalized catalog of preloaded scientific Python packages (such as numpy, pandas, matplotlib, seaborn, scipy, and scikit-learn).

Fields: id (PK), display_name (unique), package_name (unique), description, is_preloaded, display_order

Indexes: Unique index on package_name.

### lms_course_category

Categorizes courses into focused tracks such as Core Python, Data Science and Visualization, Machine Learning and Deep Learning, Solid State Physics, Quantum Physics, and Semiconductor Physics.

Fields: id (PK), name (unique), slug (unique), icon_class, description, display_order, is_active, created_at, updated_at

Indexes: Unique index on slug, composite index on (is_active, display_order).

### lms_course

Master course catalog managed from the admin panel. Supports free, paid, or hybrid (containing both free and paid modules/topics) models.

Fields: id (PK), category_id (FK to lms_course_category), instructor_id (FK to core_user), primary_language_id (FK to lms_programming_language), title, short_nav_label, slug (unique), short_description, overview, thumbnail, level (beginner, intermediate, or advanced), course_type (free, paid, or hybrid), price, discount_price, currency, has_certificate, is_featured_on_home, show_in_tech_bar, is_published, seo_meta_description, display_order, created_at, updated_at

Indexes: Unique index on slug, composite index on (is_published, course_type, display_order), composite index on (category_id, is_published), composite index on (is_featured_on_home, is_published), index on show_in_tech_bar.

### lms_module

Sequential curriculum modules inside a course, each manually marked as free or paid access level by the administrator.

Fields: id (PK), course_id (FK to lms_course), title, description, access_level (free or paid), display_order, created_at, updated_at

Indexes: Composite index on (course_id, display_order), index on (course_id, access_level).

### lms_lesson

Sub-menu topics inside a module displayed in the left Course Navigation Pane. Supports structured CMS titles, optional subtitles, single-container rich text prose, LaTeX math, YouTube-hosted video lecture links, and downloadable notes.

Fields: id (PK), module_id (FK to lms_module), title, subtitle, slug, display_order, access_level (free or paid), text_content, youtube_video_url, video_duration_seconds, attachment_file, xp_reward, estimated_minutes, is_published, created_at, updated_at

Indexes: Unique composite index on (module_id, slug), composite index on (module_id, is_published, display_order), index on access_level.

### lms_lesson_image

Positioned illustrations, physics diagrams, and charts embedded inside a lesson topic.

Fields: id (PK), lesson_id (FK to lms_lesson), image, caption, alt_text, insert_after_paragraph, position_alignment (full_width, center, left_float, right_float, or grid_2col), display_size (small, medium, large, or full), display_order, created_at

Indexes: Composite index on (lesson_id, insert_after_paragraph, display_order).

### lms_lesson_code_example

CMS-controlled single-container lesson blocks deciding per item whether it renders as an explanatory text block, static code snippet, or runnable Python playground with Try It Yourself launch.

Fields: id (PK), lesson_id (FK to lms_lesson), language_id (FK to lms_programming_language), block_type (playground, code, or text), title, description, starter_code, expected_output, supports_plot_output, is_runnable, insert_after_paragraph, display_order, created_at, updated_at

Indexes: Composite index on (lesson_id, display_order).

### lms_example_library

Normalized bridge table specifying which lms_python_library packages a code example uses.

Fields: id (PK), example_id (FK to lms_lesson_code_example), library_id (FK to lms_python_library)

Indexes: Unique composite index on (example_id, library_id).

### lms_exercise

Free practice exercises (fill-in-the-blank, code-fix, and Python problem-solving) attached to topics or modules for all logged-in users.

Fields: id (PK), course_id (FK to lms_course), module_id (FK to lms_module, nullable), lesson_id (FK to lms_lesson, nullable), title, prompt, exercise_type (fill_in_blank, code_fix, or python_problem_solving), code_template, test_assertions_code, expected_answer_text, hint, access_level (default free), xp_reward, display_order, created_at, updated_at

Indexes: Composite index on (course_id, lesson_id, display_order), index on (module_id, display_order).

### lms_assessment

Unified dynamic assessment header supporting free practice quizzes and paid graded module or final exams. Total marks, pass threshold, number of questions drawn per attempt, and manual review requirements are configured per course and per exam from the admin panel.

Fields: id (PK), course_id (FK to lms_course), module_id (FK to lms_module, nullable), lesson_id (FK to lms_lesson, nullable), title, assessment_type (practice_quiz, module_exam, or final_exam), access_level (free or paid), total_marks, pass_percentage, questions_per_attempt, max_attempts (default 3 for final exams), requires_manual_review, time_limit_minutes, xp_reward, is_published, display_order, created_at, updated_at

Indexes: Composite index on (course_id, assessment_type, is_published), index on module_id, index on access_level.

### lms_assessment_question

Question bank supporting MCQ, Python coding problems, and written analytical responses. Pool sizing allows up to three retake attempts to receive non-repeating question sets, with each question carrying its own admin-defined mark weight.

Fields: id (PK), assessment_id (FK to lms_assessment), question_format (mcq, python_coding, or written), pool_tier (for non-repeating retake selection), question_text, code_snippet, starter_code, test_assertions_code, grading_keywords_or_rubric, sample_answer, marks, display_order, created_at, updated_at

Indexes: Composite index on (assessment_id, pool_tier, display_order), index on question_format.

### lms_question_option

Normalized answer choices for MCQ questions in 1NF/3NF, allowing the administrator to write explicit explanations for why the correct option is right and why each incorrect choice is wrong.

Fields: id (PK), question_id (FK to lms_assessment_question), option_text, is_correct, explanation, display_order

Indexes: Composite index on (question_id, display_order), index on (question_id, is_correct).

### lms_wishlist

Stores courses saved by LMS visitors or logged-in learners to their personal Wishlist for quick access and future enrollment.

Fields: id (PK), user_id (FK to core_user), course_id (FK to lms_course), created_at

Indexes: Unique composite index on (user_id, course_id), composite index on (user_id, created_at).

### lms_promo_code

Stores promotional discount codes maintained alongside course fees from both Django Admin and the Custom Admin CRM. Supports course-specific codes (editable inline alongside course fee on lms_course) as well as global paid-course codes, specifying percentage discount, validity dates, and usage caps.

Fields: id (PK), code (unique), description, course_id (FK to lms_course, nullable), applies_to_all_courses, discount_percentage, max_uses, used_count, is_active, valid_from, valid_until, created_by (FK to core_user), created_at, updated_at

Indexes: Unique index on code, composite index on (is_active, valid_from, valid_until), composite index on (course_id, is_active).

### lms_cart_item

Stores paid or hybrid courses added to a learner's cart along with an optional applied promo code. Course fee, discount percentage, discount amount, and final payable fee compute dynamically on the server from lms_course and lms_promo_code without storing redundant price attributes.

Fields: id (PK), user_id (FK to core_user), course_id (FK to lms_course), promo_code_id (FK to lms_promo_code, nullable), added_at, updated_at

Indexes: Unique composite index on (user_id, course_id), index on promo_code_id, composite index on (user_id, added_at).

### lms_access_code

Stores cryptographically hashed admin-generated unlock codes used to grant paid course access at checkout without an external payment gateway.

Fields: id (PK), code_hash (unique), code_hint, course_id (FK to lms_course, nullable), applies_to_all_paid, assigned_email, max_uses, used_count, is_active, expires_at, created_by, created_at

Indexes: Unique index on code_hash, composite index on (is_active, expires_at), index on assigned_email, index on course_id.

### lms_enrollment

Records each learner's enrollment and current access tier in a course.

Fields: id (PK), user_id (FK to core_user), course_id (FK to lms_course), access_tier (free or paid), unlock_source (free_signup, access_code, or admin_manual), status (active, expired, or revoked), enrolled_at, unlocked_at

Indexes: Unique composite index on (user_id, course_id), composite index on (user_id, status, access_tier), index on (course_id, status).

### lms_code_redemption

Audit record connecting a redeemed access code directly to the resulting enrollment in 3NF without repeating user or course foreign keys, while optionally storing the applied promo code and immutable transaction snapshots (original fee, discount percentage, and final payable fee) captured at checkout time.

Fields: id (PK), access_code_id (FK to lms_access_code), enrollment_id (FK to lms_enrollment), promo_code_id (FK to lms_promo_code, nullable), original_fee_snapshot, discount_percentage_snapshot, final_fee_snapshot, ip_address, redeemed_at

Indexes: Unique composite index on (access_code_id, enrollment_id), index on promo_code_id, index on redeemed_at.

### lms_lesson_progress

Tracks individual topic completion and video playback progress per learner.

Fields: id (PK), user_id (FK to core_user), lesson_id (FK to lms_lesson), is_completed, video_watched_seconds, completed_at, updated_at

Indexes: Unique composite index on (user_id, lesson_id), composite index on (user_id, is_completed).

### lms_exercise_progress

Tracks solved exercises per learner.

Fields: id (PK), user_id (FK to core_user), exercise_id (FK to lms_exercise), is_solved, attempts_count, solved_at

Indexes: Unique composite index on (user_id, exercise_id), index on (user_id, is_solved).

### lms_assessment_attempt

Records each quiz or graded exam attempt (up to max_attempts, tracking attempt_number 1, 2, or 3), server-computed score totals, and manual review status for final, coding, and written exams.

Fields: id (PK), user_id (FK to core_user), assessment_id (FK to lms_assessment), attempt_number, score_obtained, total_marks, score_percentage, passed, grading_status (auto_graded, pending_review, or graded), reviewed_by (FK to core_user, nullable), attempted_at, graded_at

Indexes: Unique composite index on (user_id, assessment_id, attempt_number), composite index on (grading_status, attempted_at).

### lms_attempt_answer

Normalized per-question submission rows belonging to an assessment attempt in 3NF, storing MCQ choice, Python code and execution output, or written answers alongside marks awarded and instructor feedback.

Fields: id (PK), attempt_id (FK to lms_assessment_attempt), question_id (FK to lms_assessment_question), selected_option_id (FK to lms_question_option, nullable), submitted_code, execution_output, written_response, marks_awarded, is_correct, reviewer_feedback

Indexes: Unique composite index on (attempt_id, question_id), index on is_correct.

### lms_learner_stats

One-to-one summary table storing lightweight learner progress metrics.

Fields: id (PK), user_id (FK to core_user, unique), total_xp, current_streak_days, longest_streak_days, last_activity_date

Indexes: Unique index on user_id.

### lms_bookmark

Saved topics and study notes per learner.

Fields: id (PK), user_id (FK to core_user), lesson_id (FK to lms_lesson), personal_note, created_at

Indexes: Unique composite index on (user_id, lesson_id).

### lms_certificate

Verifiable digital certificate generated automatically when a paid subscriber finishes all required modules and passes all graded exams. Recipient display name resolves cleanly via user_id in 3NF.

Fields: id (PK), user_id (FK to core_user), course_id (FK to lms_course), certificate_code (unique), overall_percentage, issued_at, certificate_pdf_url, is_valid

Indexes: Unique index on certificate_code, unique composite index on (user_id, course_id), index on is_valid.

### lms_certificate_module_score

Normalized module-by-module percentage score breakdown attached to each issued certificate.

Fields: id (PK), certificate_id (FK to lms_certificate), module_id (FK to lms_module), percentage_score

Indexes: Unique composite index on (certificate_id, module_id).

---

## 7. High-Efficiency Indexing and Query Optimization Summary

1. Foreign Key and Slug Coverage: Every foreign key column and public URL slug carries a B-Tree index to keep joins and route lookups fast under both SQLite and PostgreSQL.
2. Composite Filter Indexes: High-traffic list queries—published blog posts by category and date, published LMS courses by category and type, lessons ordered inside modules, and active enrollments per user—are backed by multi-column composite indexes matching the exact WHERE and ORDER BY clauses.
3. Conflict and Security Hot-Path Indexes: Service booking conflict checks use a covering composite index on (service_id, date_from, date_to, status). Access-code lookups use a unique index on code_hash and promo-code validations use a unique index on code inside row-locked transactions, keeping brute-force checks and concurrent usage-count updates instantaneous. Unique composite indexes on (user_id, course_id) prevent duplicate entries in lms_wishlist, lms_cart_item, and lms_enrollment.
4. Lifecycle Signals: User creation provisions core_user_profile and lms_learner_stats; user deletion purges OTP caches and revokes refresh tokens. Practice MCQ quizzes auto-grade immediately on the server, while written exams, coding tests, and final exams enter pending_review until the superuser submits final marks in the Custom Admin grading console, at which point percentages and pass/fail status calculate automatically. Once a paid learner completes 100 percent of all course topics and required tasks and passes all required exams, lms_certificate and lms_certificate_module_score rows generate automatically. Portfolio V2 initializes with a fresh clean database rather than migrating legacy V1 records.
