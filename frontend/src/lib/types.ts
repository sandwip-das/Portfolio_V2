export interface BackendHealth {
  status: string;
  service: string;
  database?: { connected: boolean; engine: string };
}

export interface CoreSiteSettings {
  app_base_url: string;
  blog_app_url: string;
  lms_app_url: string;
  is_publicly_accessible: boolean;
  site_title: string;
  brand_name: string;
  nav_name: string;
  logo?: string | null;
  favicon?: string | null;
  hero_greeting: string;
  hero_name: string;
  hero_tagline: string;
  hero_description: string;
  hero_primary_cta_text: string;
  hero_secondary_cta_text: string;
  hero_bg_image?: string | null;
  hero_profile_image?: string | null;
  resume_file?: string | null;
  about_title: string;
  about_who_am_i: string;
  about_description: string;
  experience_section_title: string;
  technical_skills_title: string;
  technical_skills_description: string;
  projects_section_title: string;
  projects_description: string;
  services_section_title: string;
  services_description: string;
  reviews_section_title: string;
  blog_preview_title: string;
  blog_preview_description: string;
  blog_preview_cta_text: string;
  lms_preview_title: string;
  lms_preview_description: string;
  lms_preview_cta_text: string;
  contact_heading: string;
  contact_sub_heading: string;
  contact_text: string;
  footer_copyright: string;
  seo_meta_description: string;
  seo_keywords: string;
  seo_og_image?: string | null;
}

export interface NavbarMenuItem {
  id: number;
  name: string;
  target_type: "section" | "internal" | "external";
  target_identifier: string;
  open_in_new_tab: boolean;
  display_order: number;
}

export interface SocialLinkItem {
  id: number;
  platform_name: string;
  profile_url: string;
  icon_class: string;
}

export interface AcademicItem {
  id: number;
  institution_name: string;
  institution_logo?: string | null;
  degree_name: string;
  institution_link: string;
  summary_text: string;
}

export interface ExperienceItem {
  id: number;
  company_name: string;
  company_logo?: string | null;
  designation: string;
  start_date: string;
  end_date: string | null;
  is_current: boolean;
  description: string;
}

export interface SkillCategoryItem {
  id: number;
  name: string;
  skills: Array<{
    id: number;
    name: string;
    is_featured_card: boolean;
    technology?: { name: string; dominant_color: string } | null;
  }>;
}

export interface TrainingItem {
  id: number;
  record_type: "training" | "certification";
  course_name: string;
  organization_name: string;
  delivery_mode: string;
  badge_image?: string | null;
  verification_link: string;
}

export interface ProjectItem {
  id: number;
  title: string;
  slug: string;
  description: string;
  cover_image?: string | null;
  live_link: string;
  repo_link: string;
  technologies: Array<{ id: number; name: string; dominant_color: string }>;
  gallery_images: Array<{ id: number; image: string; caption: string }>;
}

export interface ServiceItem {
  id: number;
  title: string;
  icon_class: string;
  short_summary: string;
  features: Array<{ id: number; feature_text: string }>;
}

export interface ReviewItem {
  id: number;
  reviewer_name: string;
  avatar_image?: string | null;
  profession: string;
  location: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface CoreBootstrapResponse {
  site_settings: CoreSiteSettings;
  navbar_menus: NavbarMenuItem[];
  social_links: SocialLinkItem[];
  academic_backgrounds: AcademicItem[];
  experiences: ExperienceItem[];
  skill_categories: SkillCategoryItem[];
  trainings: TrainingItem[];
  certifications: TrainingItem[];
  projects: ProjectItem[];
  services: ServiceItem[];
  reviews: ReviewItem[];
}

export interface UserProfileDTO {
  profile_picture?: string | null;
  contact_number: string;
  profession: string;
  organization: string;
  interest_field: string;
  highest_degree: string;
  location: string;
  bio: string;
}

export interface UserDTO {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  has_blog_access?: boolean;
  has_lms_access?: boolean;
  date_joined: string;
  profile: UserProfileDTO;
}

export interface PositionedImageDTO {
  id: number;
  image: string;
  caption: string;
  alt_text: string;
  insert_after_paragraph: number;
  position_alignment:
    | "full_width"
    | "center"
    | "left_float"
    | "right_float"
    | "grid_2col"
    | "grid_4col"
    | "carousel";
  display_size: "small" | "medium" | "large" | "full";
  rounded_corners?: boolean;
}

export interface BlogReferenceItem {
  id?: number;
  title: string;
  url?: string;
  reference_type: "reference" | "source" | "acknowledgement" | "copyright" | "resource";
  note?: string;
  display_order?: number;
}

export interface BlogSiteSettings {
  app_base_url: string;
  portfolio_home_url: string;
  blog_title: string;
  brand_name: string;
  hero_heading: string;
  hero_subtitle: string;
  search_placeholder: string;
  posts_per_page: number;
  default_theme: "dark" | "light";
  allow_theme_toggle: boolean;
  default_reading_width: "narrow" | "standard" | "wide";
  auth_gate_heading: string;
  auth_gate_message: string;
  back_to_portfolio_label: string;
  footer_text: string;
  seo_meta_description: string;
}

export interface BlogPostSummary {
  id: number;
  title: string;
  slug: string;
  cover_image?: string | null;
  excerpt: string;
  category: { id: number; name: string; slug: string; badge_color: string };
  tags: Array<{ id: number; name: string; slug: string }>;
  author_name: string;
  reading_time_minutes: number;
  published_at: string | null;
  like_count: number;
  comment_count: number;
  view_count?: number;
  is_bookmarked?: boolean;
}

export interface LMSSiteSettings {
  app_base_url: string;
  portfolio_home_url: string;
  lms_title: string;
  academy_name: string;
  hero_heading: string;
  hero_subtitle: string;
  search_placeholder: string;
  show_courses_dropdown: boolean;
  show_tech_topbar: boolean;
  enable_wishlist: boolean;
  enable_cart_and_promo: boolean;
  default_theme: "dark" | "light";
  allow_theme_toggle: boolean;
  enable_code_playground: boolean;
  enable_latex_math: boolean;
  enable_xp_and_streak: boolean;
  default_currency: string;
  checkout_code_instructions_text: string;
  back_to_portfolio_label: string;
  footer_text: string;
  auth_gate_heading: string;
  auth_gate_message: string;
}

export interface CoursePricing {
  currency: string;
  original_fee: string;
  base_fee: string;
  promo_code: string | null;
  discount_percentage: string;
  discount_amount: string;
  final_fee: string;
}

export interface CourseSummary {
  id: number;
  title: string;
  short_nav_label: string;
  slug: string;
  short_description: string;
  thumbnail?: string | null;
  level: string;
  course_type: "free" | "paid" | "hybrid";
  price: string;
  discount_price?: string | null;
  currency: string;
  pricing: CoursePricing;
  has_certificate: boolean;
  is_featured_on_home: boolean;
  show_in_tech_bar: boolean;
  category: { id: number; name: string; slug: string; icon_class: string };
  primary_language: { id: number; name: string; runtime_identifier: string };
  is_wishlisted: boolean;
  is_in_cart: boolean;
}
