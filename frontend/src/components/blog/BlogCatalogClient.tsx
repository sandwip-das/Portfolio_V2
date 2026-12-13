"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, BookOpen, MessageSquare, Search, ThumbsUp } from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { apiRequest } from "@/lib/clientApi";
import type { BlogPostSummary, BlogSiteSettings } from "@/lib/types";
import { setAuthModalOpen, useAppDispatch, useAppSelector } from "@/store/store";

export function BlogCatalogClient({
  siteSettings,
  categories,
  tags,
  initialPosts,
}: {
  siteSettings: BlogSiteSettings | null;
  categories: Array<{ id: number; name: string; slug: string; badge_color: string }>;
  tags: Array<{ id: number; name: string; slug: string }>;
  initialPosts: BlogPostSummary[];
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);

  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [selectedTag, setSelectedTag] = useState("");
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [savedPosts, setSavedPosts] = useState<BlogPostSummary[]>([]);

  const handleToggleSavedTab = async () => {
    if (!user) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    if (!showSavedOnly) {
      const res = await apiRequest<BlogPostSummary[]>("/api/v1/blog/bookmarks/");
      if (res.ok) setSavedPosts(res.data || []);
      setShowSavedOnly(true);
    } else {
      setShowSavedOnly(false);
    }
  };

  const activePool = showSavedOnly ? savedPosts : initialPosts;
  const filtered = useMemo(() => {
    return activePool.filter((p) => {
      const qMatch =
        !query.trim() ||
        p.title.toLowerCase().includes(query.toLowerCase()) ||
        p.excerpt.toLowerCase().includes(query.toLowerCase());
      const cMatch = !selectedCategory || p.category?.slug === selectedCategory;
      const tMatch = !selectedTag || p.tags.some((t) => t.slug === selectedTag);
      return qMatch && cMatch && tMatch;
    });
  }, [activePool, query, selectedCategory, selectedTag]);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-orange-500" />
            <span className="text-lg font-bold text-[var(--text-heading)]">
              {siteSettings?.blog_title || "Technical Blog"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link href={siteSettings?.portfolio_home_url || "/"}>
              <GlossyButton variant="secondary" className="min-h-[40px] px-3 py-1.5 text-xs">
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{siteSettings?.back_to_portfolio_label || "Back to Portfolio"}</span>
              </GlossyButton>
            </Link>
            {(siteSettings?.allow_theme_toggle ?? true) && <ThemeToggle scope="blog" />}
            {user ? (
              <Link href="/profile" className="rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-xs font-semibold">
                {user.username}
              </Link>
            ) : (
              <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="min-h-[40px] px-3 py-1.5 text-xs">
                Sign In
              </GlossyButton>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <GlassCard className="space-y-4">
          <h1 className="text-3xl font-extrabold text-[var(--text-heading)] sm:text-4xl">
            {siteSettings?.hero_heading || "Engineering, AI, and Physics Notes"}
          </h1>
          <p className="max-w-2xl text-sm text-[var(--text-muted)]">
            {siteSettings?.hero_subtitle}
          </p>
          <div className="relative max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[var(--text-muted)]" />
            <GlossyInput
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={siteSettings?.search_placeholder || "Search articles..."}
              className="pl-10"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setShowSavedOnly(false);
                setSelectedCategory("");
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                !selectedCategory && !showSavedOnly
                  ? "bg-orange-500 text-white"
                  : "border border-[var(--border-subtle)] text-[var(--text-muted)]"
              }`}
            >
              All Categories
            </button>
            <button
              type="button"
              onClick={() => void handleToggleSavedTab()}
              className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                showSavedOnly
                  ? "bg-emerald-600 text-white"
                  : "border border-[var(--border-subtle)] text-[var(--text-muted)]"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" /> Saved Articles
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.slug === selectedCategory ? "" : cat.slug)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                  selectedCategory === cat.slug
                    ? "bg-orange-500 text-white"
                    : "border border-[var(--border-subtle)] text-[var(--text-muted)]"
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
                className={`rounded-lg px-2.5 py-1 ${
                  selectedTag === tag.slug ? "bg-pink-600 text-white" : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                }`}
              >
                #{tag.name}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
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
      </main>
    </div>
  );
}
