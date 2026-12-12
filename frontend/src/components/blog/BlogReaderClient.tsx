"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bookmark, Lock, MessageSquare, ThumbsDown, ThumbsUp, Trash2 } from "lucide-react";
import { GlassCard, GlossyButton, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { RichMediaRenderer } from "@/components/ui/RichMediaRenderer";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { apiRequest } from "@/lib/clientApi";
import type { PositionedImageDTO } from "@/lib/types";
import { setAuthModalOpen, useAppDispatch, useAppSelector } from "@/store/store";

export interface BlogArticlePayload {
  id: number;
  title: string;
  slug: string;
  cover_image?: string | null;
  excerpt: string;
  author_name: string;
  reading_time_minutes: number;
  is_gated: boolean;
  preview_paragraphs?: string[];
  auth_gate_heading?: string;
  auth_gate_message?: string;
  content?: string;
  reading_width?: "narrow" | "standard" | "wide";
  enable_drop_cap?: boolean;
  positioned_images?: PositionedImageDTO[];
  like_count: number;
  dislike_count?: number;
  user_reaction?: "like" | "dislike" | null;
  is_bookmarked?: boolean;
  comments?: Array<{
    id: number;
    parent: number | null;
    author_name: string;
    content: string;
    created_at: string;
    like_count: number;
    dislike_count: number;
  }>;
}

export function BlogReaderClient({ initialArticle }: { initialArticle: BlogArticlePayload | null }) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);

  const [article, setArticle] = useState<BlogArticlePayload | null>(initialArticle);
  const [readProgress, setReadProgress] = useState(0);
  const [commentText, setCommentText] = useState("");
  const [replyParentId, setReplyParentId] = useState<number | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      setReadProgress(total > 0 ? Math.min(100, (window.scrollY / total) * 100) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Automatically unlock full article when user logs in via AuthGateModal
  useEffect(() => {
    if (user && article?.slug && article.is_gated) {
      void apiRequest<BlogArticlePayload>(`/api/v1/blog/posts/${article.slug}/`).then((res) => {
        if (res.ok) setArticle(res.data);
      });
    }
  }, [user, article?.slug, article?.is_gated]);

  if (!article) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-16 text-center">
        <GlassCard className="space-y-4">
          <h1 className="text-xl font-bold text-[var(--text-heading)]">Article Not Found</h1>
          <Link href="/blog">
            <GlossyButton>Return to Blog</GlossyButton>
          </Link>
        </GlassCard>
      </main>
    );
  }

  const widthClass =
    article.reading_width === "narrow"
      ? "max-w-[720px]"
      : article.reading_width === "wide"
      ? "max-w-[960px]"
      : "max-w-[820px]";

  const handleReact = async (reaction_type: "like" | "dislike") => {
    const res = await apiRequest<{ user_reaction: "like" | "dislike" | null; like_count: number; dislike_count: number }>(
      `/api/v1/blog/posts/${article.slug}/react/`,
      { method: "POST", body: JSON.stringify({ reaction_type }) }
    );
    if (res.ok) {
      setArticle({ ...article, ...res.data });
    }
  };

  const handleBookmark = async () => {
    const res = await apiRequest<{ is_bookmarked: boolean }>(
      `/api/v1/blog/posts/${article.slug}/bookmark/`,
      { method: "POST" }
    );
    if (res.ok) {
      setArticle({ ...article, is_bookmarked: res.data.is_bookmarked });
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    const res = await apiRequest<NonNullable<BlogArticlePayload["comments"]>[number]>(
      `/api/v1/blog/posts/${article.slug}/comments/`,
      {
        method: "POST",
        body: JSON.stringify({ content: commentText, parent: replyParentId }),
      }
    );
    if (res.ok) {
      setArticle({
        ...article,
        comments: [...(article.comments || []), res.data],
      });
      setCommentText("");
      setReplyParentId(null);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    const res = await apiRequest(`/api/v1/blog/comments/${commentId}/`, { method: "DELETE" });
    if (res.ok) {
      setArticle({
        ...article,
        comments: (article.comments || []).filter((c) => c.id !== commentId),
      });
    }
  };

  return (
    <div className="min-h-screen pb-16">
      <div className="fixed left-0 right-0 top-0 z-50 h-1 bg-transparent">
        <div
          className="h-full bg-gradient-to-r from-orange-500 to-pink-500"
          style={{ width: `${readProgress}%` }}
        />
      </div>

      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <Link href="/blog" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-heading)] hover:text-orange-500">
            <ArrowLeft className="h-4 w-4" />
            <span>All Articles</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle scope="blog" />
            {!user && (
              <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="min-h-[40px] px-3 py-1.5 text-xs">
                Sign In
              </GlossyButton>
            )}
          </div>
        </div>
      </header>

      <article className={`mx-auto mt-8 px-4 ${widthClass}`}>
        <h1 className="text-3xl font-extrabold leading-tight text-[var(--text-heading)] sm:text-4xl">
          {article.title}
        </h1>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          By {article.author_name} • {article.reading_time_minutes} min read
        </p>

        {article.cover_image && (
          <img src={article.cover_image} alt={article.title} className="my-6 max-h-[420px] w-full rounded-2xl object-cover" />
        )}

        {article.is_gated ? (
          <div className="space-y-6">
            <div className="prose-reading space-y-4">
              {(article.preview_paragraphs || [article.excerpt]).map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
            <GlassCard className="space-y-4 border-orange-500/40 text-center">
              <Lock className="mx-auto h-8 w-8 text-orange-400" />
              <h2 className="text-xl font-bold text-[var(--text-heading)]">
                {article.auth_gate_heading || "Sign in to continue reading"}
              </h2>
              <p className="mx-auto max-w-md text-sm text-[var(--text-muted)]">
                {article.auth_gate_message}
              </p>
              <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>
                Sign In / Register with Email
              </GlossyButton>
            </GlassCard>
          </div>
        ) : (
          <div className="space-y-8">
            <RichMediaRenderer
              html={article.content || ""}
              images={article.positioned_images || []}
              enableDropCap={article.enable_drop_cap}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-y border-[var(--border-subtle)] py-4">
              <div className="flex gap-2">
                <GlossyButton
                  variant={article.user_reaction === "like" ? "primary" : "secondary"}
                  onClick={() => handleReact("like")}
                >
                  <ThumbsUp className="h-4 w-4" />
                  <span>{article.like_count}</span>
                </GlossyButton>
                <GlossyButton
                  variant={article.user_reaction === "dislike" ? "danger" : "secondary"}
                  onClick={() => handleReact("dislike")}
                >
                  <ThumbsDown className="h-4 w-4" />
                  <span>{article.dislike_count ?? 0}</span>
                </GlossyButton>
              </div>
              <GlossyButton variant={article.is_bookmarked ? "emerald" : "secondary"} onClick={handleBookmark}>
                <Bookmark className="h-4 w-4" />
                <span>{article.is_bookmarked ? "Bookmarked" : "Bookmark"}</span>
              </GlossyButton>
            </div>

            <section className="space-y-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text-heading)]">
                <MessageSquare className="h-5 w-5 text-orange-400" />
                <span>Comments ({article.comments?.length ?? 0})</span>
              </h2>
              <form onSubmit={handleCommentSubmit} className="space-y-3">
                {replyParentId && (
                  <p className="text-xs text-orange-400">
                    Replying to comment #{replyParentId}{" "}
                    <button type="button" onClick={() => setReplyParentId(null)} className="underline">
                      Cancel
                    </button>
                  </p>
                )}
                <GlossyTextarea
                  rows={3}
                  placeholder="Share a technical thought or question..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <GlossyButton type="submit">Post Comment</GlossyButton>
              </form>

              <div className="space-y-3">
                {(article.comments || []).map((c) => (
                  <GlassCard key={c.id} className={`p-4 ${c.parent ? "ml-6 border-l-2 border-l-orange-500" : ""}`}>
                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                      <span className="font-semibold text-[var(--text-heading)]">{c.author_name}</span>
                      <div className="flex gap-3">
                        <button type="button" onClick={() => setReplyParentId(c.id)} className="hover:text-orange-400">
                          Reply
                        </button>
                        <button type="button" onClick={() => handleDeleteComment(c.id)} className="hover:text-rose-400">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 text-sm text-[var(--text-prose)]">{c.content}</p>
                  </GlassCard>
                ))}
              </div>
            </section>
          </div>
        )}
      </article>
    </div>
  );
}
