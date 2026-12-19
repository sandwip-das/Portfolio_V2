"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Edit3,
  Eye,
  List,
  Lock,
  LogOut,
  MessageSquare,
  Printer,
  SendHorizontal,
  Share2,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { BlogProfileModal, BlogReaderProfileButton } from "@/components/blog/BlogProfileModal";
import { BlogReferencesSection } from "@/components/blog/BlogReferencesSection";
import { BlogShareModal } from "@/components/blog/BlogShareModal";
import { GlassCard, GlossyButton } from "@/components/ui/GlassPrimitives";
import { RichMediaRenderer } from "@/components/ui/RichMediaRenderer";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { resolveBlogTitle, resolvePortalLandingPath } from "@/lib/branding";
import { apiRequest } from "@/lib/clientApi";
import type { BlogPostSummary, BlogReferenceItem, BlogSiteSettings, PositionedImageDTO } from "@/lib/types";
import { setAuthModalOpen, setUser, useAppDispatch, useAppSelector } from "@/store/store";

export interface BlogCommentItem {
  id: number;
  parent: number | null;
  author_name: string;
  content: string;
  is_edited?: boolean;
  is_owner?: boolean;
  user_reaction?: "like" | "dislike" | null;
  created_at: string;
  like_count: number;
  dislike_count: number;
}

export interface BlogArticlePayload {
  id: number;
  title: string;
  slug: string;
  cover_image?: string | null;
  excerpt: string;
  author_name: string;
  reading_time_minutes: number;
  view_count?: number;
  published_at?: string | null;
  category?: { id: number; name: string; slug: string } | null;
  tags?: Array<{ id: number; name: string; slug: string }>;
  is_gated: boolean;
  preview_paragraphs?: string[];
  auth_gate_heading?: string;
  auth_gate_message?: string;
  content?: string;
  reading_width?: "narrow" | "standard" | "wide";
  line_height_preset?: "compact" | "comfortable" | "relaxed";
  paragraph_spacing?: string;
  target_lines_per_paragraph?: number;
  show_table_of_contents?: boolean;
  enable_drop_cap?: boolean;
  acknowledgement_note?: string;
  positioned_images?: PositionedImageDTO[];
  references?: BlogReferenceItem[];
  like_count: number;
  dislike_count?: number;
  user_reaction?: "like" | "dislike" | null;
  is_bookmarked?: boolean;
  can_print_pdf?: boolean;
  comments?: BlogCommentItem[];
  related_posts?: BlogPostSummary[];
}

function CommentBranch({
  comment,
  childrenMap,
  depth,
  editingCommentId,
  editingText,
  setEditingText,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
  onReact,
  onReply,
}: {
  comment: BlogCommentItem;
  childrenMap: Map<number, BlogCommentItem[]>;
  depth: number;
  editingCommentId: number | null;
  editingText: string;
  setEditingText: (val: string) => void;
  onStartEdit: (c: BlogCommentItem) => void;
  onCancelEdit: () => void;
  onSaveEdit: (id: number) => void;
  onDelete: (id: number) => void;
  onReact: (id: number, reaction: "like" | "dislike") => void;
  onReply: (id: number) => void;
}) {
  const replies = childrenMap.get(comment.id) || [];
  const indentStyle = depth > 0 ? { marginLeft: `${Math.min(depth, 4) * 1.25}rem` } : undefined;

  return (
    <div className="space-y-2" style={indentStyle}>
      <GlassCard className={`p-3 ${depth > 0 ? "border-l-2 border-l-[var(--blog-accent)]" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span className="font-semibold text-[var(--text-heading)]">
            {comment.author_name} {comment.is_edited && <span className="text-[10px] opacity-75">(edited)</span>}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onReact(comment.id, "like")}
              className={`inline-flex items-center gap-1 ${
                comment.user_reaction === "like" ? "font-bold text-[var(--blog-accent)]" : "hover:text-[var(--blog-accent)]"
              }`}
            >
              <ThumbsUp className="h-3 w-3" /> {comment.like_count}
            </button>
            <button
              type="button"
              onClick={() => onReact(comment.id, "dislike")}
              className={`inline-flex items-center gap-1 ${
                comment.user_reaction === "dislike" ? "font-bold text-[var(--accent-rose)]" : "hover:text-[var(--accent-rose)]"
              }`}
            >
              <ThumbsDown className="h-3 w-3" /> {comment.dislike_count}
            </button>
            <button type="button" onClick={() => onReply(comment.id)} className="hover:text-[var(--blog-accent)]">
              Reply
            </button>
            {comment.is_owner && (
              <>
                <button type="button" onClick={() => onStartEdit(comment)} className="hover:text-[var(--blog-accent)]">
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button type="button" onClick={() => onDelete(comment.id)} className="hover:text-[var(--accent-rose)]">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {editingCommentId === comment.id ? (
          <div className="mt-1.5 flex items-center gap-2">
            <input
              type="text"
              placeholder="Update your comment..."
              value={editingText}
              onChange={(e) => setEditingText(e.target.value)}
              className="glossy-field h-8 min-w-0 flex-1 rounded-lg px-2.5 text-xs"
            />
            <button
              type="button"
              onClick={() => onSaveEdit(comment.id)}
              className="blog-active h-8 rounded-lg px-2.5 text-xs font-semibold text-white transition hover:brightness-110"
            >
              Save
            </button>
            <button
              type="button"
              onClick={onCancelEdit}
              className="h-8 rounded-lg border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-heading)]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-prose)] sm:text-sm">{comment.content}</p>
        )}
      </GlassCard>

      {replies.map((child) => (
        <CommentBranch
          key={child.id}
          comment={child}
          childrenMap={childrenMap}
          depth={depth + 1}
          editingCommentId={editingCommentId}
          editingText={editingText}
          setEditingText={setEditingText}
          onStartEdit={onStartEdit}
          onCancelEdit={onCancelEdit}
          onSaveEdit={onSaveEdit}
          onDelete={onDelete}
          onReact={onReact}
          onReply={onReply}
        />
      ))}
    </div>
  );
}

export function BlogReaderClient({
  initialArticle,
  siteSettings = null,
}: {
  initialArticle: BlogArticlePayload | null;
  siteSettings?: BlogSiteSettings | null;
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const blogUser = user && (user.has_blog_access ?? true) ? user : null;
  const userId = blogUser?.id ?? null;

  const [article, setArticle] = useState<BlogArticlePayload | null>(initialArticle);
  const [readProgress, setReadProgress] = useState(0);
  const [commentText, setCommentText] = useState("");
  const [replyParentId, setReplyParentId] = useState<number | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingText, setEditingText] = useState("");
  const [feedback, setFeedback] = useState<{ msg: string; err: boolean } | null>(null);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState("");

  const commentInputRef = useRef<HTMLInputElement | null>(null);
  const prevUserIdRef = useRef<number | null>(userId);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setShareUrl(window.location.href);
    }
  }, [article?.slug]);

  const blogTitle = resolveBlogTitle(siteSettings?.blog_title);

  const showNotice = (msg: string, err = false) => {
    setFeedback({ msg, err });
    setTimeout(() => setFeedback(null), 4000);
  };

  useEffect(() => {
    const onScroll = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      setReadProgress(total > 0 ? Math.min(100, (window.scrollY / total) * 100) : 0);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!article?.slug) return;
    if (prevUserIdRef.current !== userId || (userId && article.is_gated)) {
      prevUserIdRef.current = userId;
      void apiRequest<BlogArticlePayload>(`/api/v1/blog/posts/${article.slug}/`).then((res) => {
        if (res.ok) setArticle(res.data);
      });
    }
  }, [userId, article?.slug, article?.is_gated]);

  const tocItems = useMemo(() => {
    if (!article?.content) return [];
    const chunks = article.content.split(/(?<=<\/p>|<\/h2>|<\/h3>|<\/pre>)|\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    const items: Array<{ id: string; text: string; level: string }> = [];
    chunks.forEach((chunk, idx) => {
      let localCount = idx * 10;
      const matches = [...chunk.matchAll(/<(h2|h3)([^>]*)>([\s\S]*?)<\/\1>/gi)];
      for (const m of matches) {
        localCount += 1;
        const attrs = m[2] || "";
        const idMatch = attrs.match(/\bid=["']([^"']+)["']/i);
        const anchorId = idMatch?.[1] || `sec-${localCount}`;
        const cleanText = m[3].replace(/<[^>]+>/g, "").trim();
        if (cleanText) {
          items.push({ id: anchorId, text: cleanText, level: m[1].toLowerCase() });
        }
      }
    });
    return items;
  }, [article?.content]);

  const { rootComments, childrenByParent } = useMemo(() => {
    const all = article?.comments || [];
    const map = new Map<number, BlogCommentItem[]>();
    const roots: BlogCommentItem[] = [];
    for (const c of all) {
      if (c.parent) {
        const list = map.get(c.parent) || [];
        list.push(c);
        map.set(c.parent, list);
      } else {
        roots.push(c);
      }
    }
    return { rootComments: roots, childrenByParent: map };
  }, [article?.comments]);

  if (!article) {
    return (
      <main className="mx-auto w-full max-w-4xl px-[47px] py-16 text-center sm:px-[63px] lg:px-[79px]">
        <GlassCard className="space-y-4">
          <h1 className="text-xl font-bold text-[var(--text-heading)]">Article Not Found</h1>
          <Link href="/blog">
            <GlossyButton>Return to {blogTitle}</GlossyButton>
          </Link>
        </GlassCard>
      </main>
    );
  }

  const requireLogin = () => {
    if (!blogUser) {
      showNotice("Please sign in with your name and email to continue reading or comment.", true);
      dispatch(setAuthModalOpen(true));
      return true;
    }
    return false;
  };

  const handleSignOut = async () => {
    await apiRequest("/api/v1/auth/logout/", { method: "POST" });
    dispatch(setUser(null));
    window.location.assign(resolvePortalLandingPath("blog"));
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      setShareUrl(window.location.href);
    }
    setShareOpen(true);
  };

  const widthClass =
    article.reading_width === "narrow"
      ? "max-w-[920px]"
      : article.reading_width === "wide"
      ? "max-w-[1380px]"
      : "max-w-[1160px]";

  const lineHeightClass =
    article.line_height_preset === "compact"
      ? "leading-normal"
      : article.line_height_preset === "relaxed"
      ? "leading-loose"
      : "leading-relaxed";

  const handleReact = async (reaction_type: "like" | "dislike") => {
    if (requireLogin()) return;
    const res = await apiRequest<{
      user_reaction: "like" | "dislike" | null;
      like_count: number;
      dislike_count: number;
      detail?: string;
    }>(`/api/v1/blog/posts/${article.slug}/react/`, {
      method: "POST",
      body: JSON.stringify({ reaction_type }),
    });
    if (res.ok) {
      setArticle({ ...article, ...res.data });
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
    } else {
      showNotice(res.data.detail || "Unable to save reaction.", true);
    }
  };

  const handleBookmark = async () => {
    if (requireLogin()) return;
    const res = await apiRequest<{ is_bookmarked: boolean; detail?: string }>(
      `/api/v1/blog/posts/${article.slug}/bookmark/`,
      { method: "POST" }
    );
    if (res.ok) {
      setArticle({ ...article, is_bookmarked: res.data.is_bookmarked });
      showNotice(res.data.is_bookmarked ? "Saved to your bookmarks." : "Removed from bookmarks.");
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
    } else {
      showNotice(res.data.detail || "Unable to update bookmark.", true);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requireLogin()) return;
    if (!commentText.trim()) {
      showNotice("Please enter a comment first.", true);
      return;
    }
    const res = await apiRequest<BlogCommentItem & { detail?: string }>(
      `/api/v1/blog/posts/${article.slug}/comments/`,
      {
        method: "POST",
        body: JSON.stringify({ content: commentText, parent: replyParentId }),
      }
    );
    if (res.ok) {
      setArticle({ ...article, comments: [...(article.comments || []), res.data] });
      setCommentText("");
      setReplyParentId(null);
      showNotice("Comment posted.");
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
    } else {
      showNotice(res.data.detail || "Could not post comment.", true);
    }
  };

  const handleSaveCommentEdit = async (commentId: number) => {
    if (!editingText.trim()) return;
    const res = await apiRequest<BlogCommentItem & { detail?: string }>(
      `/api/v1/blog/comments/${commentId}/`,
      { method: "PATCH", body: JSON.stringify({ content: editingText }) }
    );
    if (res.ok) {
      setArticle({
        ...article,
        comments: (article.comments || []).map((c) => (c.id === commentId ? res.data : c)),
      });
      setEditingCommentId(null);
      showNotice("Comment updated.");
    } else {
      showNotice(res.data.detail || "Only the comment author can edit this comment.", true);
    }
  };

  const handleCommentReact = async (commentId: number, reaction_type: "like" | "dislike") => {
    if (requireLogin()) return;
    const res = await apiRequest<{
      user_reaction: "like" | "dislike" | null;
      like_count: number;
      dislike_count: number;
      detail?: string;
    }>(`/api/v1/blog/comments/${commentId}/react/`, {
      method: "POST",
      body: JSON.stringify({ reaction_type }),
    });
    if (res.ok) {
      setArticle({
        ...article,
        comments: (article.comments || []).map((c) =>
          c.id === commentId
            ? {
                ...c,
                user_reaction: res.data.user_reaction,
                like_count: res.data.like_count,
                dislike_count: res.data.dislike_count,
              }
            : c
        ),
      });
    } else if (res.status === 401) {
      dispatch(setAuthModalOpen(true));
    } else {
      showNotice(res.data.detail || "Unable to react to comment.", true);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    const res = await apiRequest<{ detail?: string }>(`/api/v1/blog/comments/${commentId}/`, { method: "DELETE" });
    if (res.ok) {
      const collectDescendants = (targetId: number): Set<number> => {
        const ids = new Set([targetId]);
        for (const child of childrenByParent.get(targetId) || []) {
          for (const sub of collectDescendants(child.id)) ids.add(sub);
        }
        return ids;
      };
      const removed = collectDescendants(commentId);
      setArticle({
        ...article,
        comments: (article.comments || []).filter((c) => !removed.has(c.id)),
      });
      showNotice("Comment deleted.");
    } else {
      showNotice(res.data?.detail || "Only the comment author can delete this comment.", true);
    }
  };

  const showToc = !article.is_gated && (article.show_table_of_contents ?? true) && tocItems.length > 0;

  return (
    <div className="blog-shell min-h-screen pb-14">
      <div className="fixed left-0 right-0 top-0 z-50 h-1 bg-transparent print:hidden">
        <div
          className="blog-active h-full"
          style={{ width: `${readProgress}%` }}
        />
      </div>

      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/90 backdrop-blur-xl print:hidden">
        <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-2 px-[47px] py-3 sm:px-[63px] lg:px-[79px]">
          <div className="flex items-center gap-3">
            <Link
              href="/blog"
              className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-heading)] hover:text-[var(--blog-accent)]"
            >
              <BookOpen className="h-4 w-4 text-[var(--blog-accent)]" />
              <span>{blogTitle}</span>
            </Link>
            <Link
              href="/blog"
              className="blog-hover hidden items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-sm font-medium text-[var(--text-prose)] transition sm:inline-flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Articles</span>
            </Link>
          </div>
          <div className="flex items-center gap-2">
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
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 text-xs text-[var(--accent-rose)] hover:border-rose-400"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="blog-active min-h-[38px] border-0 px-4 py-1.5 text-sm">
                Sign In
              </GlossyButton>
            )}
          </div>
        </div>
      </header>

      {feedback && (
        <div
          className={`fixed bottom-5 right-5 z-50 rounded-xl border bg-[var(--surface-card)] px-4 py-2.5 text-xs font-semibold shadow-xl print:hidden ${
            feedback.err
              ? "border-rose-500/40 text-[var(--accent-rose)]"
              : "border-emerald-500/40 text-[var(--accent-emerald)]"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <div className={`mx-auto mt-6 grid w-full gap-6 px-[47px] sm:px-[63px] lg:px-[79px] ${showToc ? "max-w-[1680px] lg:grid-cols-12" : widthClass}`}>
        <article className={showToc ? "lg:col-span-9" : ""}>
          {article.category && (
            <Link
              href={`/blog?category=${encodeURIComponent(article.category.slug)}`}
              className="blog-soft mb-2 inline-block rounded-full border px-3 py-0.5 text-xs font-semibold transition hover:brightness-110"
            >
              {article.category.name}
            </Link>
          )}
          <h1 className="text-3xl font-extrabold leading-tight text-[var(--text-heading)] sm:text-4xl">
            {article.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            <span>By {article.author_name}</span>
            <span>• {article.reading_time_minutes} min read</span>
            {article.published_at && <span>• {new Date(article.published_at).toLocaleDateString()}</span>}
            {typeof article.view_count === "number" && (
              <span className="inline-flex items-center gap-1">
                • <Eye className="h-3.5 w-3.5" /> {article.view_count} views
              </span>
            )}
          </div>

          {(article.tags || []).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {article.tags!.map((tag) => (
                <Link
                  key={tag.id}
                  href={`/blog?tag=${encodeURIComponent(tag.slug)}`}
                  className="blog-hover rounded-lg border border-transparent bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] text-[var(--text-muted)] transition"
                >
                  #{tag.name}
                </Link>
              ))}
            </div>
          )}

          {showToc && (
            <div className="mt-4 lg:hidden print:hidden">
              <button
                type="button"
                onClick={() => setMobileTocOpen((v) => !v)}
                className="blog-hover inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--blog-accent)] transition"
              >
                <List className="h-3.5 w-3.5" />
                <span>{mobileTocOpen ? "Hide Contents" : "Table of Contents"}</span>
              </button>
              {mobileTocOpen && (
                <GlassCard className="mt-2 space-y-1 p-3 text-xs">
                  {tocItems.map((item) => (
                    <a
                      key={item.id}
                      href={`#${item.id}`}
                      onClick={() => setMobileTocOpen(false)}
                      className={`block truncate py-0.5 text-[var(--text-muted)] hover:text-[var(--blog-accent)] ${
                        item.level === "h3" ? "pl-3 text-[11px]" : "font-medium"
                      }`}
                    >
                      {item.text}
                    </a>
                  ))}
                </GlassCard>
              )}
            </div>
          )}

          {article.cover_image && (
            <img src={article.cover_image} alt={article.title} className="my-5 max-h-[420px] w-full rounded-2xl object-cover" />
          )}

          {article.is_gated ? (
            <div className="space-y-6">
              <div className="prose-reading space-y-4">
                {(article.preview_paragraphs || [article.excerpt]).map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
              <GlassCard className="space-y-4 border-[var(--blog-soft-border)] text-center">
                <Lock className="mx-auto h-8 w-8 text-[var(--blog-accent)]" />
                <h2 className="text-xl font-bold text-[var(--text-heading)]">
                  {article.auth_gate_heading || "Sign in to continue reading"}
                </h2>
                <p className="mx-auto max-w-md text-sm text-[var(--text-muted)]">
                  {article.auth_gate_message}
                </p>
                <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))} className="blog-active border-0">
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
                lineHeightClass={lineHeightClass}
                paragraphSpacing={article.paragraph_spacing || "1.25rem"}
              />

              <BlogReferencesSection
                acknowledgementNote={article.acknowledgement_note}
                references={article.references}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[var(--border-subtle)] py-3 print:hidden">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleReact("like")}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                      article.user_reaction === "like"
                        ? "blog-active shadow-sm"
                        : "blog-hover border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-prose)]"
                    }`}
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    <span>{article.like_count}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleReact("dislike")}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                      article.user_reaction === "dislike"
                        ? "border-rose-500 bg-rose-600 text-white"
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-prose)] hover:border-rose-400"
                    }`}
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    <span>{article.dislike_count ?? 0}</span>
                  </button>
                  <span
                    title="Total reads"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-xs font-semibold text-[var(--text-muted)]"
                  >
                    <Eye className="h-3.5 w-3.5 text-[var(--blog-accent)]" />
                    <span>{article.view_count ?? 0}</span>
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleShare}
                    className="blog-hover inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-xs font-semibold text-[var(--text-prose)] transition"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBookmark()}
                    className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                      article.is_bookmarked
                        ? "border-emerald-500 bg-emerald-600 text-white"
                        : "border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-prose)] hover:border-emerald-500"
                    }`}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>{article.is_bookmarked ? "Bookmarked" : "Bookmark"}</span>
                  </button>
                  {article.can_print_pdf && (
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="blog-hover inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 text-xs font-semibold text-[var(--text-prose)] transition"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Print / PDF</span>
                    </button>
                  )}
                </div>
              </div>

              {(article.related_posts || []).length > 0 && (
                <section className="space-y-4 print:hidden">
                  <h2 className="text-lg font-bold text-[var(--text-heading)]">Related Articles</h2>
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {article.related_posts!.map((rp) => (
                      <Link key={rp.id} href={`/blog/${rp.slug}`}>
                        <GlassCard className="h-full space-y-2 transition hover:border-[var(--blog-hover-border)]">
                          <span className="text-[11px] font-semibold text-[var(--blog-accent)]">{rp.category?.name}</span>
                          <h3 className="font-bold text-[var(--text-heading)]">{rp.title}</h3>
                          <p className="line-clamp-2 text-xs text-[var(--text-muted)]">{rp.excerpt}</p>
                        </GlassCard>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              <section className="space-y-3 print:hidden">
                <h2 className="flex items-center gap-2 text-base font-bold text-[var(--text-heading)] sm:text-lg">
                  <MessageSquare className="h-4 w-4 text-[var(--blog-accent)]" />
                  <span>Comments ({article.comments?.length ?? 0})</span>
                </h2>
                <form onSubmit={handleCommentSubmit} className="space-y-1.5">
                  {replyParentId && (
                    <p className="text-[11px] text-[var(--blog-accent)]">
                      Replying to comment #{replyParentId}{" "}
                      <button type="button" onClick={() => setReplyParentId(null)} className="underline">
                        Cancel
                      </button>
                    </p>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      ref={commentInputRef}
                      type="text"
                      placeholder={blogUser ? "Write a comment..." : "Sign in to join the discussion..."}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      className="glossy-field h-9 min-w-0 flex-1 rounded-xl px-3 py-1 text-xs text-[var(--text-prose)] placeholder:text-xs placeholder:text-[var(--text-muted)]/80 sm:text-sm"
                    />
                    <button
                      type="submit"
                      aria-label="Post comment"
                      title="Post comment"
                      className="blog-active inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow transition hover:brightness-110"
                    >
                      <SendHorizontal className="h-4 w-4" />
                    </button>
                  </div>
                </form>

                <div className="space-y-2">
                  {rootComments.map((c) => (
                    <CommentBranch
                      key={c.id}
                      comment={c}
                      childrenMap={childrenByParent}
                      depth={0}
                      editingCommentId={editingCommentId}
                      editingText={editingText}
                      setEditingText={setEditingText}
                      onStartEdit={(item) => {
                        setEditingCommentId(item.id);
                        setEditingText(item.content);
                      }}
                      onCancelEdit={() => setEditingCommentId(null)}
                      onSaveEdit={(id) => void handleSaveCommentEdit(id)}
                      onDelete={(id) => void handleDeleteComment(id)}
                      onReact={(id, rx) => void handleCommentReact(id, rx)}
                      onReply={(id) => {
                        if (requireLogin()) return;
                        setReplyParentId(id);
                        commentInputRef.current?.focus();
                      }}
                    />
                  ))}
                </div>
              </section>
            </div>
          )}
        </article>

        {showToc && (
          <aside className="hidden lg:col-span-3 lg:block print:hidden">
            <GlassCard className="sticky top-24 space-y-2 p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--blog-accent)]">
                <List className="h-3.5 w-3.5" /> Table of Contents
              </h3>
              <nav className="space-y-1.5 text-xs">
                {tocItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className={`block truncate text-[var(--text-muted)] transition hover:text-[var(--blog-accent)] ${
                      item.level === "h3" ? "pl-3 text-[11px]" : "font-medium"
                    }`}
                  >
                    {item.text}
                  </a>
                ))}
              </nav>
            </GlassCard>
          </aside>
        )}
      </div>

      {siteSettings?.footer_text && (
        <footer className="mt-12 border-t border-[var(--border-subtle)] py-5 text-center text-xs text-[var(--text-muted)] print:hidden">
          <div className="mx-auto w-full max-w-[1680px] px-[47px] sm:px-[63px] lg:px-[79px]">{siteSettings.footer_text}</div>
        </footer>
      )}

      <BlogShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={article.title}
        shareUrl={shareUrl}
      />

      <BlogProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        onBookmarkChanged={(slug, isBm) => {
          if (article.slug === slug) {
            setArticle({ ...article, is_bookmarked: isBm });
          }
        }}
      />
    </div>
  );
}
