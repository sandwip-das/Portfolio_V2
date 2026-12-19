"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Clock,
  Eye,
  Flame,
  Layers,
  LogOut,
  MessageSquare,
  Search,
  Sparkles,
  ThumbsUp,
} from "lucide-react";
import { BlogProfileModal, BlogReaderProfileButton } from "@/components/blog/BlogProfileModal";
import { GlassCard, GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { resolveBlogTitle, resolvePortalLandingPath } from "@/lib/branding";
import { apiRequest } from "@/lib/clientApi";
import type { BlogPostSummary, BlogSiteSettings } from "@/lib/types";
import { setAuthModalOpen, setUser, useAppDispatch, useAppSelector } from "@/store/store";

type SortMode = "latest" | "popular" | "most_commented";

export function BlogCatalogClient({
  siteSettings,
  categories,
  tags,
  initialPosts,
  initialHasMore = false,
  initialQuery = "",
  initialCategory = "",
  initialTag = "",
  initialSaved = false,
}: {
  siteSettings: BlogSiteSettings | null;
  categories: Array<{ id: number; name: string; slug: string; badge_color: string }>;
  tags: Array<{ id: number; name: string; slug: string }>;
  initialPosts: BlogPostSummary[];
  initialHasMore?: boolean;
  initialQuery?: string;
  initialCategory?: string;
  initialTag?: string;
  initialSaved?: boolean;
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const blogUser = user && (user.has_blog_access ?? true) ? user : null;
  const userId = blogUser?.id ?? null;
  const prevUserIdRef = useRef<number | null>(userId);

  const [posts, setPosts] = useState<BlogPostSummary[]>(initialPosts);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedTag, setSelectedTag] = useState(initialTag);
  const [sortMode, setSortMode] = useState<SortMode>("latest");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [savedPosts, setSavedPosts] = useState<BlogPostSummary[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [feedback, setFeedback] = useState("");

  const blogTitle = resolveBlogTitle(siteSettings?.blog_title);

  const fetchFilteredPosts = async (
    nextQ: string,
    nextCat: string,
    nextTag: string,
    nextSort: SortMode,
    targetPage = 1,
    append = false
  ) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoadingList(true);
    }
    const params = new URLSearchParams();
    params.set("page", String(targetPage));
    params.set("sort", nextSort);
    if (nextQ.trim()) params.set("q", nextQ.trim());
    if (nextCat) params.set("category", nextCat);
    if (nextTag) params.set("tag", nextTag);

    const res = await apiRequest<{ results?: BlogPostSummary[]; next?: string | null }>(
      `/api/v1/blog/posts/?${params.toString()}`
    );
    setLoadingList(false);
    setLoadingMore(false);
    if (res.ok) {
      const incoming = res.data.results || [];
      if (append) {
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...incoming.filter((p) => !seen.has(p.id))];
        });
      } else {
        setPosts(incoming);
      }
      setPage(targetPage);
      setHasMore(Boolean(res.data.next));
    } else if (append) {
      setFeedback("Unable to load more articles.");
    }
  };

  const loadSavedPosts = async () => {
    setLoadingSaved(true);
    setFeedback("");
    const res = await apiRequest<BlogPostSummary[]>("/api/v1/blog/bookmarks/");
    setLoadingSaved(false);
    if (res.ok) {
      setSavedPosts(res.data || []);
      setShowSavedOnly(true);
      setSelectedCategory("");
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
      setFeedback("Please sign in to view your saved articles.");
    } else {
      setFeedback("Unable to load saved articles right now.");
    }
  };

  useEffect(() => {
    if (initialSaved && blogUser) {
      void loadSavedPosts();
    }
  }, [initialSaved, blogUser]);

  useEffect(() => {
    if (prevUserIdRef.current !== userId) {
      prevUserIdRef.current = userId;
      void fetchFilteredPosts(query, selectedCategory, selectedTag, sortMode, 1, false);
    }
  }, [userId]);

  const handleToggleSavedTab = async () => {
    if (!blogUser) {
      setFeedback("Please sign in with your name and email to access your bookmarked articles.");
      dispatch(setAuthModalOpen(true));
      return;
    }
    if (!showSavedOnly) {
      await loadSavedPosts();
    } else {
      setShowSavedOnly(false);
    }
  };

  const handleCardBookmark = async (e: React.MouseEvent, post: BlogPostSummary) => {
    e.preventDefault();
    e.stopPropagation();
    if (!blogUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ is_bookmarked: boolean }>(`/api/v1/blog/posts/${post.slug}/bookmark/`, {
      method: "POST",
    });
    if (res.ok) {
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, is_bookmarked: res.data.is_bookmarked } : p))
      );
      if (showSavedOnly && !res.data.is_bookmarked) {
        setSavedPosts((prev) => prev.filter((p) => p.id !== post.id));
      }
      setFeedback(res.data.is_bookmarked ? "Saved to bookmarks." : "Removed from bookmarks.");
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showSavedOnly) {
      void fetchFilteredPosts(query, selectedCategory, selectedTag, sortMode, 1, false);
    }
  };

  const handleSignOut = async () => {
    await apiRequest("/api/v1/auth/logout/", { method: "POST" });
    dispatch(setUser(null));
    setShowSavedOnly(false);
    setSavedPosts([]);
    window.location.assign(resolvePortalLandingPath("blog"));
  };

  const resetAllFilters = () => {
    setQuery("");
    setSelectedCategory("");
    setSelectedTag("");
    setSortMode("latest");
    setShowSavedOnly(false);
    setFeedback("");
    if (typeof window !== "undefined" && window.location.search) {
      window.history.replaceState(null, "", resolvePortalLandingPath("blog"));
    }
    void fetchFilteredPosts("", "", "", "latest", 1, false);
  };

  const activePool = showSavedOnly ? savedPosts : posts;
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return activePool.filter((p) => {
      const qMatch =
        !needle ||
        p.title.toLowerCase().includes(needle) ||
        p.excerpt.toLowerCase().includes(needle) ||
        p.tags.some((t) => t.name.toLowerCase().includes(needle) || t.slug.toLowerCase().includes(needle)) ||
        (p.category?.name || "").toLowerCase().includes(needle);
      const cMatch = !selectedCategory || p.category?.slug === selectedCategory;
      const tMatch = !selectedTag || p.tags.some((t) => t.slug === selectedTag);
      return qMatch && cMatch && tMatch;
    });
  }, [activePool, query, selectedCategory, selectedTag]);

  const showSpotlight =
    !loadingList && !showSavedOnly && !query.trim() && !selectedCategory && !selectedTag && filtered.length > 0;
  const spotlightPost = showSpotlight ? filtered[0] : null;
  const gridPosts = showSpotlight ? filtered.slice(1) : filtered;

  return (
    <div className="min-h-screen">
      {/* Top Editorial Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-3 px-[47px] py-3 sm:px-[63px] lg:px-[79px]">
          <Link href="/blog" onClick={resetAllFilters} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-600 to-indigo-600 text-white shadow-md shadow-pink-500/20">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-base font-extrabold leading-none text-[var(--text-heading)] sm:text-lg">
                {blogTitle}
              </span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Technical Journal
              </span>
            </div>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleToggleSavedTab()}
              disabled={loadingSaved}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-sm font-semibold transition ${
                showSavedOnly
                  ? "border-emerald-500 bg-emerald-600 text-white"
                  : "border-[var(--border-subtle)] text-[var(--text-prose)] hover:border-pink-500"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{loadingSaved ? "Loading..." : "Saved Articles"}</span>
            </button>

            {(siteSettings?.allow_theme_toggle ?? true) && <ThemeToggle scope="blog" />}

            {blogUser ? (
              <div className="flex items-center gap-1.5">
                <BlogReaderProfileButton
                  name={blogUser.first_name || blogUser.username}
                  avatarUrl={blogUser.profile?.profile_picture}
                  onClick={() => setProfileOpen(true)}
                />
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  title="Sign Out"
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 text-xs text-rose-400 hover:border-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="min-h-[38px] px-4 py-1.5 text-sm">
                Sign In
              </GlossyButton>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1680px] space-y-7 px-[47px] py-6 sm:px-[63px] lg:px-[79px]">
        {feedback && (
          <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-4 py-2.5 text-xs font-medium text-indigo-400">
            {feedback}
          </div>
        )}

        {/* Industry Publication Hero Masthead */}
        <section className="relative overflow-hidden rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-xl backdrop-blur-xl sm:p-9">
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-pink-500/15 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-indigo-500/12 blur-3xl" />

          <div className="relative z-10 grid items-center gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="inline-flex items-center gap-2 rounded-full border border-pink-500/35 bg-pink-500/10 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[var(--accent-pink)]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>{blogTitle} • Original Engineering &amp; Research Notes</span>
              </div>

              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-[var(--text-heading)] sm:text-4xl lg:text-5xl">
                {siteSettings?.hero_heading || "Research, Python Engineering & Applied Physics Journal"}
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
                {siteSettings?.hero_subtitle ||
                  "Long-form technical essays, numerical derivations, system architecture breakdowns, and interactive field notes written independently from practical builds."}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 lg:col-span-4">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-center">
                <p className="text-2xl font-extrabold text-[var(--text-heading)]">{posts.length}</p>
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Articles Loaded</p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-center">
                <p className="text-2xl font-extrabold text-[var(--accent-indigo)]">{categories.length}</p>
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Tracks</p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-center">
                <p className="text-2xl font-extrabold text-[var(--accent-pink)]">{tags.length}</p>
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Topics</p>
              </div>
            </div>
          </div>

          {/* Integrated Search + Sort + Category Strip */}
          <div className="relative z-10 mt-6 space-y-4 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <form onSubmit={handleSearchSubmit} className="relative min-w-[240px] flex-1 max-w-xl">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <GlossyInput
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={siteSettings?.search_placeholder || "Search articles, tags, architecture topics..."}
                  className="pl-9"
                />
              </form>

              {!showSavedOnly && (
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                  <span className="mr-1 text-[var(--text-muted)]">Sort:</span>
                  {(
                    [
                      { key: "latest", label: "Latest" },
                      { key: "popular", label: "Most Liked" },
                      { key: "most_commented", label: "Most Discussed" },
                    ] as const
                  ).map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => {
                        setSortMode(s.key);
                        void fetchFilteredPosts(query, selectedCategory, selectedTag, s.key, 1, false);
                      }}
                      className={`rounded-xl px-3.5 py-2 transition ${
                        sortMode === s.key
                          ? "bg-gradient-to-r from-pink-600 to-indigo-600 text-white shadow-sm"
                          : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-pink-500 hover:text-[var(--text-heading)]"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--text-muted)]">
                <Layers className="h-3.5 w-3.5" /> Topics:
              </span>
              <button
                type="button"
                onClick={resetAllFilters}
                className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                  !selectedCategory && !selectedTag && !query && !showSavedOnly
                    ? "bg-gradient-to-r from-pink-600 to-indigo-600 text-white shadow-sm"
                    : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-pink-500 hover:text-[var(--text-heading)]"
                }`}
              >
                All Categories
              </button>
              {categories.map((cat) => {
                const nextCat = cat.slug === selectedCategory ? "" : cat.slug;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setShowSavedOnly(false);
                      setSelectedCategory(nextCat);
                      void fetchFilteredPosts(query, nextCat, selectedTag, sortMode, 1, false);
                    }}
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
                      selectedCategory === cat.slug && !showSavedOnly
                        ? "bg-gradient-to-r from-pink-600 to-indigo-600 text-white shadow-sm"
                        : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-pink-500 hover:text-[var(--text-heading)]"
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 font-semibold text-[var(--text-muted)]">Tags:</span>
                {tags.map((tag) => {
                  const nextTag = selectedTag === tag.slug ? "" : tag.slug;
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => {
                        setSelectedTag(nextTag);
                        if (!showSavedOnly) {
                          void fetchFilteredPosts(query, selectedCategory, nextTag, sortMode, 1, false);
                        }
                      }}
                      className={`rounded-lg px-2.5 py-1 transition ${
                        selectedTag === tag.slug
                          ? "bg-gradient-to-r from-pink-600 to-indigo-600 text-white shadow-sm"
                          : "bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-[var(--accent-pink)]"
                      }`}
                    >
                      #{tag.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Featured Editorial Lead Story */}
        {spotlightPost && (
          <Link href={`/blog/${spotlightPost.slug}`} className="group block">
            <GlassCard className="overflow-hidden p-0 transition hover:border-pink-500/60">
              <div className="grid items-stretch lg:grid-cols-12">
                <div className="relative min-h-[240px] overflow-hidden bg-[var(--surface-subtle)] lg:col-span-6">
                  {spotlightPost.cover_image ? (
                    <img
                      src={spotlightPost.cover_image}
                      alt={spotlightPost.title}
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-500/20 via-indigo-500/10 to-slate-900/30">
                      <BookOpen className="h-16 w-16 text-[var(--accent-pink)]/70" />
                    </div>
                  )}
                  <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-600 to-indigo-600 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-lg">
                    <Flame className="h-3.5 w-3.5" /> Featured Dispatch
                  </span>
                </div>

                <div className="flex flex-col justify-between space-y-5 p-6 sm:p-8 lg:col-span-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-pink-500/15 px-3 py-0.5 text-xs font-bold text-[var(--accent-pink)]">
                        {spotlightPost.category?.name || "Engineering"}
                      </span>
                      <button
                        type="button"
                        aria-label="Toggle bookmark"
                        onClick={(e) => void handleCardBookmark(e, spotlightPost)}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
                      >
                        <Bookmark className={`h-4 w-4 ${spotlightPost.is_bookmarked ? "fill-emerald-400 text-emerald-400" : ""}`} />
                      </button>
                    </div>

                    <h2 className="text-2xl font-extrabold leading-snug text-[var(--text-heading)] transition group-hover:text-[var(--accent-pink)] sm:text-3xl">
                      {spotlightPost.title}
                    </h2>

                    <p className="line-clamp-4 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
                      {spotlightPost.excerpt}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4 text-xs text-[var(--text-muted)]">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-semibold text-[var(--text-heading)]">
                        {spotlightPost.author_name}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> {spotlightPost.reading_time_minutes} min read
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Eye className="h-3.5 w-3.5" /> {spotlightPost.view_count ?? 0}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ThumbsUp className="h-3.5 w-3.5" /> {spotlightPost.like_count}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageSquare className="h-3.5 w-3.5" /> {spotlightPost.comment_count}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 font-bold text-[var(--accent-pink)] group-hover:underline">
                      Read Article <ArrowRight className="h-4 w-4" />
                    </span>
                  </div>
                </div>
              </div>
            </GlassCard>
          </Link>
        )}

        {/* Main Articles Grid */}
        {loadingList ? (
          <GlassCard className="py-12 text-center text-sm text-[var(--text-muted)]">Loading articles...</GlassCard>
        ) : filtered.length === 0 ? (
          <GlassCard className="space-y-3 py-12 text-center">
            <p className="text-sm font-semibold text-[var(--text-heading)]">
              {showSavedOnly
                ? "You have no saved articles yet."
                : query || selectedCategory || selectedTag
                ? "No articles match your current filter."
                : "No blog articles published yet."}
            </p>
            {(showSavedOnly || query || selectedCategory || selectedTag) && (
              <GlossyButton variant="secondary" onClick={resetAllFilters}>
                Show All Articles
              </GlossyButton>
            )}
          </GlassCard>
        ) : (
          gridPosts.length > 0 && (
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {gridPosts.map((post) => (
                <Link key={post.id} href={`/blog/${post.slug}`} className="group">
                  <GlassCard className="flex h-full flex-col justify-between overflow-hidden p-0 transition hover:border-pink-500/60">
                    <div>
                      {post.cover_image ? (
                        <div className="h-44 overflow-hidden border-b border-[var(--border-subtle)]">
                          <img
                            src={post.cover_image}
                            alt={post.title}
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                        </div>
                      ) : (
                        <div className="flex h-32 items-center justify-center border-b border-[var(--border-subtle)] bg-gradient-to-br from-pink-500/15 to-indigo-500/10">
                          <BookOpen className="h-9 w-9 text-[var(--accent-pink)]/70" />
                        </div>
                      )}

                      <div className="space-y-3 p-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-block rounded-full bg-pink-500/15 px-2.5 py-0.5 text-[11px] font-bold text-[var(--accent-pink)]">
                            {post.category?.name}
                          </span>
                          <button
                            type="button"
                            aria-label="Toggle bookmark"
                            onClick={(e) => void handleCardBookmark(e, post)}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
                          >
                            <Bookmark className={`h-4 w-4 ${post.is_bookmarked ? "fill-emerald-400 text-emerald-400" : ""}`} />
                          </button>
                        </div>

                        <h2 className="text-lg font-bold leading-snug text-[var(--text-heading)] transition group-hover:text-[var(--accent-pink)]">
                          {post.title}
                        </h2>
                        <p className="line-clamp-3 text-sm leading-relaxed text-[var(--text-muted)]">{post.excerpt}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-5 py-3.5 text-xs text-[var(--text-muted)]">
                      <span>
                        {post.reading_time_minutes} min
                        {post.published_at ? ` • ${new Date(post.published_at).toLocaleDateString()}` : ""}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5" /> {post.view_count ?? 0}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <ThumbsUp className="h-3.5 w-3.5" /> {post.like_count}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="h-3.5 w-3.5" /> {post.comment_count}
                        </span>
                      </div>
                    </div>
                  </GlassCard>
                </Link>
              ))}
            </div>
          )
        )}

        {!showSavedOnly && hasMore && (
          <div className="flex justify-center pt-2">
            <GlossyButton
              variant="secondary"
              disabled={loadingMore}
              onClick={() => void fetchFilteredPosts(query, selectedCategory, selectedTag, sortMode, page + 1, true)}
            >
              {loadingMore ? "Loading More..." : "Load More Articles"}
            </GlossyButton>
          </div>
        )}
      </main>

      {siteSettings?.footer_text && (
        <footer className="border-t border-[var(--border-subtle)] py-5 text-center text-xs text-[var(--text-muted)]">
          <div className="mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">{siteSettings.footer_text}</div>
        </footer>
      )}

      <BlogProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onBookmarkChanged={(slug, isBm) => {
          setPosts((prev) => prev.map((p) => (p.slug === slug ? { ...p, is_bookmarked: isBm } : p)));
          if (!isBm) {
            setSavedPosts((prev) => prev.filter((p) => p.slug !== slug));
          }
        }}
      />
    </div>
  );
}
