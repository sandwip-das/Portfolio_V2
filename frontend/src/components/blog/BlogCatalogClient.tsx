"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, BookOpen, LogOut, MessageSquare, Search, ThumbsUp } from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { resolveBlogTitle } from "@/lib/branding";
import { apiRequest } from "@/lib/clientApi";
import type { BlogPostSummary, BlogSiteSettings } from "@/lib/types";
import { setAuthModalOpen, setUser, useAppDispatch, useAppSelector } from "@/store/store";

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

  const [posts, setPosts] = useState<BlogPostSummary[]>(initialPosts);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [loadingMore, setLoadingMore] = useState(false);

  const [query, setQuery] = useState(initialQuery);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedTag, setSelectedTag] = useState(initialTag);
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [savedPosts, setSavedPosts] = useState<BlogPostSummary[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [feedback, setFeedback] = useState("");

  const blogTitle = resolveBlogTitle(siteSettings?.blog_title);
  const portfolioHome = siteSettings?.portfolio_home_url || "/";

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
    if (initialSaved && user) {
      void loadSavedPosts();
    }
  }, [initialSaved, user]);

  const handleToggleSavedTab = async () => {
    if (!user) {
      setFeedback("Please sign in to access your bookmarked articles.");
      dispatch(setAuthModalOpen(true));
      return;
    }
    if (!showSavedOnly) {
      await loadSavedPosts();
    } else {
      setShowSavedOnly(false);
    }
  };

  const handleLoadMore = async () => {
    const nextPage = page + 1;
    setLoadingMore(true);
    setFeedback("");
    const res = await apiRequest<{ results?: BlogPostSummary[]; next?: string | null }>(
      `/api/v1/blog/posts/?page=${nextPage}`
    );
    setLoadingMore(false);
    if (res.ok) {
      const incoming = res.data.results || [];
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...incoming.filter((p) => !seen.has(p.id))];
      });
      setPage(nextPage);
      setHasMore(Boolean(res.data.next));
    } else {
      setFeedback("Unable to load more articles.");
    }
  };

  const handleSignOut = async () => {
    await apiRequest("/api/v1/auth/logout/", { method: "POST" });
    dispatch(setUser(null));
    setShowSavedOnly(false);
    setSavedPosts([]);
  };

  const resetAllFilters = () => {
    setQuery("");
    setSelectedCategory("");
    setSelectedTag("");
    setShowSavedOnly(false);
    setFeedback("");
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

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <Link href="/blog" onClick={resetAllFilters} className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-orange-500" />
            <span className="text-lg font-bold text-[var(--text-heading)]">{blogTitle}</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <a href={portfolioHome}>
              <GlossyButton variant="secondary" className="min-h-[38px] px-3 py-1.5 text-xs">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{siteSettings?.back_to_portfolio_label || "Portfolio"}</span>
              </GlossyButton>
            </a>
            {(siteSettings?.allow_theme_toggle ?? true) && <ThemeToggle scope="blog" />}
            {user ? (
              <div className="flex items-center gap-1.5">
                <a
                  href={portfolioHome === "/" ? "/profile" : `${portfolioHome.replace(/\/$/, "")}/profile`}
                  className="rounded-xl border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-heading)] hover:border-orange-400"
                >
                  {user.username}
                </a>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  title="Sign Out"
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-rose-400 hover:border-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="min-h-[38px] px-3 py-1.5 text-xs">
                Sign In
              </GlossyButton>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] space-y-6 px-3 py-6 sm:px-4">
        {feedback && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-300">
            {feedback}
          </div>
        )}

        <GlassCard className="space-y-4">
          <h1 className="text-2xl font-extrabold text-[var(--text-heading)] sm:text-4xl">
            {siteSettings?.hero_heading || "Engineering, AI, and Physics Notes"}
          </h1>
          <p className="max-w-3xl text-sm text-[var(--text-muted)]">
            {siteSettings?.hero_subtitle}
          </p>
          <div className="relative max-w-lg">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
            <GlossyInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={siteSettings?.search_placeholder || "Search articles, tags, or topics..."}
              className="pl-10"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={resetAllFilters}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                !selectedCategory && !selectedTag && !query && !showSavedOnly
                  ? "bg-orange-500 text-white"
                  : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-orange-400"
              }`}
            >
              All Categories
            </button>
            <button
              type="button"
              onClick={() => void handleToggleSavedTab()}
              disabled={loadingSaved}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                showSavedOnly
                  ? "bg-emerald-600 text-white"
                  : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-emerald-400"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" />
              <span>{loadingSaved ? "Loading Saved..." : "Saved Articles"}</span>
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setShowSavedOnly(false);
                  setSelectedCategory(cat.slug === selectedCategory ? "" : cat.slug);
                }}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  selectedCategory === cat.slug && !showSavedOnly
                    ? "bg-orange-500 text-white"
                    : "border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-orange-400"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </GlassCard>

        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-[var(--text-muted)]">Tags:</span>
            {tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => setSelectedTag(selectedTag === tag.slug ? "" : tag.slug)}
                className={`rounded-lg px-2.5 py-1 transition ${
                  selectedTag === tag.slug
                    ? "bg-pink-600 text-white"
                    : "bg-[var(--surface-subtle)] text-[var(--text-muted)] hover:text-orange-400"
                }`}
              >
                #{tag.name}
              </button>
            ))}
          </div>
        )}

        {filtered.length === 0 ? (
          <GlassCard className="space-y-3 py-10 text-center">
            <p className="text-sm font-semibold text-[var(--text-heading)]">
              {showSavedOnly ? "You have no saved articles yet." : "No articles match your current filter."}
            </p>
            <GlossyButton variant="secondary" onClick={resetAllFilters}>
              Show All Articles
            </GlossyButton>
          </GlassCard>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((post) => (
              <Link key={post.id} href={`/blog/${post.slug}`}>
                <GlassCard className="flex h-full flex-col justify-between space-y-4 transition hover:border-orange-500/60">
                  <div className="space-y-3">
                    {post.cover_image && (
                      <img src={post.cover_image} alt={post.title} className="h-44 w-full rounded-xl object-cover" />
                    )}
                    <span className="inline-block rounded-full bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-orange-400">
                      {post.category?.name}
                    </span>
                    <h2 className="text-lg font-bold text-[var(--text-heading)]">{post.title}</h2>
                    <p className="line-clamp-3 text-sm text-[var(--text-muted)]">{post.excerpt}</p>
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs text-[var(--text-muted)]">
                    <span>{post.reading_time_minutes} min read</span>
                    <div className="flex items-center gap-3">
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
        )}

        {!showSavedOnly && hasMore && (
          <div className="flex justify-center pt-2">
            <GlossyButton variant="secondary" disabled={loadingMore} onClick={() => void handleLoadMore()}>
              {loadingMore ? "Loading More..." : "Load More Articles"}
            </GlossyButton>
          </div>
        )}
      </main>

      {siteSettings?.footer_text && (
        <footer className="border-t border-[var(--border-subtle)] py-5 text-center text-xs text-[var(--text-muted)]">
          <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-4">{siteSettings.footer_text}</div>
        </footer>
      )}
    </div>
  );
}
