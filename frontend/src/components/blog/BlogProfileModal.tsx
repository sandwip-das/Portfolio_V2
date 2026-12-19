"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bookmark,
  BookOpen,
  Briefcase,
  Camera,
  ChevronDown,
  ChevronRight,
  Eye,
  Heart,
  Lock,
  LogOut,
  MapPin,
  MessageSquare,
  Save,
  Trash2,
  User,
  X,
} from "lucide-react";
import { GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { resolvePortalLandingPath } from "@/lib/branding";
import { apiRequest } from "@/lib/clientApi";
import type { BlogPostSummary, UserProfileDTO } from "@/lib/types";
import { setUser, useAppDispatch, useAppSelector } from "@/store/store";

interface BlogProfilePayload {
  id: number;
  username: string;
  display_name: string;
  email: string;
  can_edit_profile: boolean;
  profile_edit_notice?: string;
  profile: UserProfileDTO | null;
  stats: {
    articles_read_count: number;
    bookmarks_count: number;
    liked_count: number;
    comments_count: number;
  };
  bookmarked_posts: BlogPostSummary[];
  liked_posts: BlogPostSummary[];
  read_history: BlogPostSummary[];
}

export function BlogReaderProfileButton({
  name,
  avatarUrl,
  onClick,
}: {
  name: string;
  avatarUrl?: string | null;
  onClick: () => void;
}) {
  const initials = (name || "R").slice(0, 2).toUpperCase();
  return (
    <button
      type="button"
      onClick={onClick}
      title="Open Reader Profile"
      className="blog-hover inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 pr-2.5 text-xs font-semibold text-[var(--text-heading)] transition"
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className="h-8 w-9 rounded-full object-cover ring-2 ring-[var(--blog-soft-border)]"
        />
      ) : (
        <span className="blog-active flex h-8 w-9 items-center justify-center rounded-full text-[11px] font-bold">
          {initials}
        </span>
      )}
      <span className="hidden max-w-[110px] truncate sm:inline">{name}</span>
      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-heading)]" />
    </button>
  );
}

export function BlogProfileModal({
  open,
  onClose,
  onBookmarkChanged,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  onBookmarkChanged?: (slug: string, isBookmarked: boolean) => void;
  onSignOut?: () => void | Promise<void>;
}) {
  const dispatch = useAppDispatch();
  const authUser = useAppSelector((s) => s.auth.user);

  const [section, setSection] = useState<"menu" | "bookmarks" | "activity" | "edit">("menu");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [data, setData] = useState<BlogProfilePayload | null>(null);
  const [notice, setNotice] = useState<{ msg: string; err: boolean } | null>(null);

  const [profession, setProfession] = useState("");
  const [location, setLocation] = useState("");
  const [interestField, setInterestField] = useState("");
  const [bio, setBio] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const hydrateFromPayload = useCallback((payload: BlogProfilePayload) => {
    setData(payload);
    setProfession(payload.profile?.profession || "");
    setLocation(payload.profile?.location || "");
    setInterestField(payload.profile?.interest_field || "");
    setBio(payload.profile?.bio || "");
  }, []);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setNotice(null);
    const res = await apiRequest<BlogProfilePayload>("/api/v1/blog/profile/");
    setLoading(false);
    if (res.ok) {
      hydrateFromPayload(res.data);
    } else {
      setNotice({ msg: "Unable to load reader profile right now.", err: true });
    }
  }, [hydrateFromPayload]);

  useEffect(() => {
    if (open) {
      setSection("menu");
      setPhotoFile(null);
      void loadProfile();
    }
  }, [open, loadProfile]);

  useEffect(() => {
    if (!open) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onEsc);
    return () => document.removeEventListener("keydown", onEsc);
  }, [open, onClose]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data?.can_edit_profile || saving) return;
    setSaving(true);
    setNotice(null);

    let res;
    if (photoFile) {
      const fd = new FormData();
      fd.append("profession", profession);
      fd.append("location", location);
      fd.append("interest_field", interestField);
      fd.append("bio", bio);
      fd.append("profile_picture", photoFile);
      res = await apiRequest<BlogProfilePayload & { detail?: string }>("/api/v1/blog/profile/", {
        method: "PATCH",
        body: fd,
      });
    } else {
      res = await apiRequest<BlogProfilePayload & { detail?: string }>("/api/v1/blog/profile/", {
        method: "PATCH",
        body: JSON.stringify({
          profession,
          location,
          interest_field: interestField,
          bio,
        }),
      });
    }

    setSaving(false);
    if (res.ok) {
      setPhotoFile(null);
      hydrateFromPayload(res.data);
      if (authUser && res.data.profile) {
        dispatch(setUser({ ...authUser, profile: res.data.profile }));
      }
      setNotice({ msg: "Profile updated.", err: false });
    } else {
      setNotice({ msg: res.data?.detail || "Unable to save profile.", err: true });
    }
  };

  const handleRemoveBookmark = async (slug: string) => {
    const res = await apiRequest<{ is_bookmarked: boolean }>(`/api/v1/blog/posts/${slug}/bookmark/`, {
      method: "POST",
    });
    if (res.ok && data) {
      const updatedBookmarks = data.bookmarked_posts.filter((p) => p.slug !== slug);
      setData({
        ...data,
        bookmarked_posts: updatedBookmarks,
        stats: {
          ...data.stats,
          bookmarks_count: updatedBookmarks.length,
        },
      });
      onBookmarkChanged?.(slug, res.data.is_bookmarked);
    }
  };

  const handleSignOutClick = async () => {
    if (onSignOut) {
      onClose();
      await onSignOut();
      return;
    }
    await apiRequest("/api/v1/auth/logout/", { method: "POST" });
    onClose();
    dispatch(setUser(null));
    window.location.assign(resolvePortalLandingPath("blog"));
  };

  if (!open) return null;

  const avatarSrc = photoPreviewUrl || data?.profile?.profile_picture || authUser?.profile?.profile_picture || null;
  const displayName = data?.display_name || authUser?.first_name || authUser?.username || "Reader";
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-label="Reader profile menu"
        className="relative z-10 flex h-full w-full max-w-[350px] flex-col overflow-y-auto border-l border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-heading)] shadow-2xl"
      >
        {/* Top Profile Header (Matched concisely to LMS Slide-Over Drawer) */}
        <div className="space-y-3 p-5 pb-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <div className="relative shrink-0">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    className="h-11 w-12 rounded-full object-cover ring-2 ring-[var(--blog-soft-border)]"
                  />
                ) : (
                  <span className="blog-active flex h-11 w-12 items-center justify-center rounded-full text-sm font-extrabold">
                    {initials}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-lg font-extrabold leading-tight text-[var(--text-heading)]">
                  {displayName}
                </p>
                <p className="truncate text-[11px] text-[var(--text-muted)]">
                  {data?.email || authUser?.email}
                </p>
                <button
                  type="button"
                  onClick={() => setSection(section === "edit" ? "menu" : "edit")}
                  className="mt-0.5 inline-flex items-center gap-0.5 text-xs font-medium text-[var(--blog-accent)] hover:underline"
                >
                  <span>{section === "edit" ? "Back to menu" : "Edit profile"}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <button
              type="button"
              aria-label="Close reader menu"
              onClick={onClose}
              className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-heading)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Concise Reader Activity Summary Card */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3.5 space-y-2.5">
            {loading && !data ? (
              <p className="py-2 text-center text-xs text-[var(--text-muted)]">Loading reader summary...</p>
            ) : (
              <>
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  <div className="rounded-lg bg-[var(--surface-subtle)] px-1.5 py-2">
                    <Eye className="mx-auto h-3.5 w-3.5 text-[var(--blog-accent)]" />
                    <p className="mt-0.5 text-sm font-extrabold text-[var(--text-heading)]">
                      {data?.stats.articles_read_count ?? 0}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">Read</p>
                  </div>
                  <div className="rounded-lg bg-[var(--surface-subtle)] px-1.5 py-2">
                    <Bookmark className="mx-auto h-3.5 w-3.5 text-[var(--blog-accent)]" />
                    <p className="mt-0.5 text-sm font-extrabold text-[var(--text-heading)]">
                      {data?.stats.bookmarks_count ?? 0}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">Saved</p>
                  </div>
                  <div className="rounded-lg bg-[var(--surface-subtle)] px-1.5 py-2">
                    <Heart className="mx-auto h-3.5 w-3.5 text-[var(--blog-accent-alt)]" />
                    <p className="mt-0.5 text-sm font-extrabold text-[var(--text-heading)]">
                      {data?.stats.liked_count ?? 0}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">Liked</p>
                  </div>
                  <div className="rounded-lg bg-[var(--surface-subtle)] px-1.5 py-2">
                    <MessageSquare className="mx-auto h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <p className="mt-0.5 text-sm font-extrabold text-[var(--text-heading)]">
                      {data?.stats.comments_count ?? 0}
                    </p>
                    <p className="text-[10px] text-[var(--text-muted)]">Notes</p>
                  </div>
                </div>
                {(profession || location) && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">
                    {profession && (
                      <span className="inline-flex items-center gap-1 truncate">
                        <Briefcase className="h-3 w-3 shrink-0 text-[var(--blog-accent)]" /> {profession}
                      </span>
                    )}
                    {location && (
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="h-3 w-3 shrink-0 text-[var(--blog-accent-alt)]" /> {location}
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {notice && (
          <p
            className={`mx-5 mb-2 rounded-xl border px-3 py-2 text-xs ${
              notice.err
                ? "border-rose-500/30 bg-rose-500/10 text-[var(--accent-rose)]"
                : "border-emerald-500/30 bg-emerald-500/10 text-[var(--blog-accent)]"
            }`}
          >
            {notice.msg}
          </p>
        )}

        {/* Drawer Menu / Precise Blog Panels */}
        <div className="flex-1">
          {section === "menu" && (
            <nav className="divide-y divide-[var(--border-subtle)]/50 text-sm font-medium">
              <div className="py-1">
                <button
                  type="button"
                  onClick={() => setSection("bookmarks")}
                  className="flex w-full items-center justify-between px-5 py-3 text-left text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <span className="flex items-center gap-3">
                    <Bookmark className="h-4 w-4 text-[var(--text-muted)]" />
                    <span>Saved Bookmarks</span>
                  </span>
                  <span className="blog-soft rounded-full border px-2 py-0.5 text-[11px] font-bold">
                    {data?.stats.bookmarks_count ?? 0}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSection("activity")}
                  className="flex w-full items-center justify-between px-5 py-3 text-left text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <span className="flex items-center gap-3">
                    <Activity className="h-4 w-4 text-[var(--text-muted)]" />
                    <span>Reading History &amp; Likes</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                </button>
                <button
                  type="button"
                  onClick={() => setSection("edit")}
                  className="flex w-full items-center justify-between px-5 py-3 text-left text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
                >
                  <span className="flex items-center gap-3">
                    <User className="h-4 w-4 text-[var(--text-muted)]" />
                    <span>Reader Profile Info</span>
                  </span>
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
                </button>
              </div>
            </nav>
          )}

          {section === "bookmarks" && (
            <div className="space-y-2.5 px-5 pb-5">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--blog-accent)]">
                  Saved Bookmarks ({data?.bookmarked_posts.length ?? 0})
                </h3>
                <button
                  type="button"
                  onClick={() => setSection("menu")}
                  className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                >
                  ← Menu
                </button>
              </div>
              {(data?.bookmarked_posts || []).length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                  No bookmarked articles yet.
                </p>
              ) : (
                data!.bookmarked_posts.map((post) => (
                  <div
                    key={post.id}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-xs"
                  >
                    <Link
                      href={`/blog/${post.slug}`}
                      onClick={onClose}
                      className="min-w-0 flex-1 space-y-0.5 hover:text-[var(--blog-accent)]"
                    >
                      <span className="text-[10px] font-semibold uppercase text-[var(--blog-accent)]">
                        {post.category?.name || "Article"}
                      </span>
                      <p className="truncate font-bold text-[var(--text-heading)]">{post.title}</p>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleRemoveBookmark(post.slug)}
                      title="Remove bookmark"
                      className="rounded-lg p-1.5 text-[var(--accent-rose)] hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {section === "activity" && (
            <div className="space-y-4 px-5 pb-5">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--blog-accent)]">
                  Reading Activity
                </h3>
                <button
                  type="button"
                  onClick={() => setSection("menu")}
                  className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                >
                  ← Menu
                </button>
              </div>

              <div className="space-y-1.5">
                <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--blog-accent-alt)]">
                  <Heart className="h-3 w-3" /> Liked ({data?.liked_posts.length ?? 0})
                </h4>
                {(data?.liked_posts || []).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No liked articles yet.</p>
                ) : (
                  data!.liked_posts.map((post) => (
                    <Link
                      key={`like_${post.id}`}
                      href={`/blog/${post.slug}`}
                      onClick={onClose}
                      className="blog-hover flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs transition"
                    >
                      <span className="truncate font-semibold text-[var(--text-heading)]">{post.title}</span>
                    </Link>
                  ))
                )}
              </div>

              <div className="space-y-1.5">
                <h4 className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[var(--blog-accent)]">
                  <BookOpen className="h-3 w-3" /> Recently Read ({data?.read_history.length ?? 0})
                </h4>
                {(data?.read_history || []).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No reading history recorded yet.</p>
                ) : (
                  data!.read_history.map((post) => (
                    <Link
                      key={`read_${post.id}`}
                      href={`/blog/${post.slug}`}
                      onClick={onClose}
                      className="blog-hover flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs transition"
                    >
                      <span className="truncate font-semibold text-[var(--text-heading)]">{post.title}</span>
                      <span className="shrink-0 text-[10px] text-[var(--text-muted)]">{post.reading_time_minutes}m</span>
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}

          {section === "edit" && (
            <form onSubmit={handleSaveProfile} className="space-y-2.5 px-5 pb-5">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--blog-accent)]">
                  Edit Profile
                </h3>
                <button
                  type="button"
                  onClick={() => setSection("menu")}
                  className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-heading)]"
                >
                  ← Menu
                </button>
              </div>

              {data?.can_edit_profile && (
                <label className="blog-hover inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs font-semibold text-[var(--text-heading)]">
                  <Camera className="h-3.5 w-3.5 text-[var(--blog-accent)]" />
                  <span>{photoFile ? photoFile.name : "Upload Profile Photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setPhotoFile(f);
                    }}
                  />
                </label>
              )}

              <div className="flex items-center gap-1.5 rounded-lg bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11px] text-[var(--text-muted)]">
                <Lock className="h-3 w-3 shrink-0" />
                <span className="truncate">{data?.username} • {data?.email} (Read-only)</span>
              </div>

              <GlossyInput
                label="Profession"
                placeholder="e.g. Researcher, Developer"
                value={profession}
                disabled={!data?.can_edit_profile}
                onChange={(e) => setProfession(e.target.value)}
              />
              <GlossyInput
                label="Location"
                placeholder="e.g. Dhaka, Bangladesh"
                value={location}
                disabled={!data?.can_edit_profile}
                onChange={(e) => setLocation(e.target.value)}
              />
              <GlossyInput
                label="Interested Topics"
                placeholder="e.g. AI, Computational Physics"
                value={interestField}
                disabled={!data?.can_edit_profile}
                onChange={(e) => setInterestField(e.target.value)}
              />
              <GlossyTextarea
                label="Short Bio"
                rows={2}
                placeholder="Brief introduction..."
                value={bio}
                disabled={!data?.can_edit_profile}
                onChange={(e) => setBio(e.target.value)}
              />

              {data?.can_edit_profile && (
                <GlossyButton type="submit" disabled={saving} className="blog-active w-full min-h-[36px] border-0 text-xs">
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? "Saving..." : "Save Profile"}</span>
                </GlossyButton>
              )}
            </form>
          )}
        </div>

        {/* Bottom Log Out Button (Inside Profile Drawer) */}
        <div className="border-t border-[var(--border-subtle)] p-2">
          <button
            type="button"
            onClick={() => void handleSignOutClick()}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-sm font-bold text-rose-500 transition hover:bg-rose-500/10"
          >
            <LogOut className="h-4 w-4" />
            <span>Log out</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
