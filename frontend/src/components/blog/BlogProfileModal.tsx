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
  Eye,
  Heart,
  Lock,
  MapPin,
  MessageSquare,
  Save,
  Trash2,
  User,
} from "lucide-react";
import { GlossyButton, GlossyInput, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";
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
      title="Open Reader Profile & Bookmarks"
      className="blog-hover inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 pr-2.5 text-xs font-semibold text-[var(--text-heading)] transition"
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name}
          className="h-8 w-9 rounded-full object-cover ring-2 ring-[var(--blog-soft-border)]"
        />
      ) : (
        <span className="blog-active flex h-8 w-9 items-center justify-center rounded-full text-[11px] font-bold text-white">
          {initials}
        </span>
      )}
      <span className="max-w-[110px] truncate">{name}</span>
      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-heading)]" />
    </button>
  );
}

export function BlogProfileModal({
  open,
  onClose,
  onBookmarkChanged,
}: {
  open: boolean;
  onClose: () => void;
  onBookmarkChanged?: (slug: string, isBookmarked: boolean) => void;
}) {
  const dispatch = useAppDispatch();
  const authUser = useAppSelector((s) => s.auth.user);

  const [tab, setTab] = useState<"profile" | "bookmarks" | "activity">("profile");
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
      setPhotoFile(null);
      void loadProfile();
    }
  }, [open, loadProfile]);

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

  const avatarSrc = photoPreviewUrl || data?.profile?.profile_picture || authUser?.profile?.profile_picture || null;
  const initials = (data?.display_name || authUser?.first_name || authUser?.username || "R")
    .slice(0, 2)
    .toUpperCase();

  return (
    <BottomSheetModal open={open} onClose={onClose} title="Reader Profile & Activity" maxWidth="max-w-2xl">
      {loading && !data ? (
        <div className="space-y-3 py-6 text-center text-xs text-[var(--text-muted)]">Loading profile...</div>
      ) : (
        <div className="space-y-4">
          {/* Identity Banner (Username + Email locked) */}
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
            <div className="relative h-16 w-16 shrink-0">
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={data?.display_name || "Reader"}
                  className="h-16 w-16 rounded-full border-2 border-[var(--blog-soft-border)] object-cover"
                />
              ) : (
                <div className="blog-soft flex h-16 w-16 items-center justify-center rounded-full border-2 text-lg font-extrabold text-[var(--text-heading)]">
                  {initials}
                </div>
              )}
              {data?.can_edit_profile && (
                <label
                  title="Upload profile photo"
                  className="blog-active absolute -bottom-1 -right-1 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] text-white shadow transition hover:brightness-110"
                >
                  <Camera className="h-3.5 w-3.5" />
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
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate text-base font-bold text-[var(--text-heading)]">
                  {data?.display_name || authUser?.first_name || authUser?.username}
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                  <Lock className="h-2.5 w-2.5" /> Read-only ID
                </span>
              </div>
              <p className="truncate text-xs text-[var(--text-muted)]">{data?.email || authUser?.email}</p>
              {(location || profession) && (
                <div className="flex flex-wrap gap-3 pt-0.5 text-[11px] text-[var(--text-prose)]">
                  {profession && (
                    <span className="inline-flex items-center gap-1">
                      <Briefcase className="h-3 w-3 text-[var(--blog-accent)]" /> {profession}
                    </span>
                  )}
                  {location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[var(--blog-accent-alt)]" /> {location}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Reader Activity Stats */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-center">
              <p className="flex items-center justify-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Eye className="h-3 w-3 text-[var(--blog-accent)]" /> Read
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-[var(--text-heading)]">
                {data?.stats.articles_read_count ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-center">
              <p className="flex items-center justify-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Bookmark className="h-3 w-3 text-[var(--accent-emerald)]" /> Bookmarks
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-[var(--text-heading)]">
                {data?.stats.bookmarks_count ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-center">
              <p className="flex items-center justify-center gap-1 text-[11px] text-[var(--text-muted)]">
                <Heart className="h-3 w-3 text-[var(--blog-accent-alt)]" /> Liked
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-[var(--text-heading)]">
                {data?.stats.liked_count ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-center">
              <p className="flex items-center justify-center gap-1 text-[11px] text-[var(--text-muted)]">
                <MessageSquare className="h-3 w-3 text-sky-400" /> Comments
              </p>
              <p className="mt-0.5 text-lg font-extrabold text-[var(--text-heading)]">
                {data?.stats.comments_count ?? 0}
              </p>
            </div>
          </div>

          {/* Section Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab("profile")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                tab === "profile" ? "blog-active" : "text-[var(--text-muted)] hover:text-[var(--text-heading)]"
              }`}
            >
              <User className="h-3.5 w-3.5" /> Basic Info
            </button>
            <button
              type="button"
              onClick={() => setTab("bookmarks")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                tab === "bookmarks" ? "bg-emerald-600 text-white" : "text-[var(--text-muted)] hover:text-[var(--text-heading)]"
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" /> Bookmarked ({data?.bookmarked_posts.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab("activity")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                tab === "activity" ? "blog-active" : "text-[var(--text-muted)] hover:text-[var(--text-heading)]"
              }`}
            >
              <Activity className="h-3.5 w-3.5" /> Reading Activity
            </button>
          </div>

          {notice && (
            <p
              className={`rounded-xl border px-3 py-2 text-xs ${
                notice.err
                  ? "border-rose-500/30 bg-rose-500/10 text-rose-400"
                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
              }`}
            >
              {notice.msg}
            </p>
          )}

          {tab === "profile" && (
            <form onSubmit={handleSaveProfile} className="space-y-3">
              {!data?.can_edit_profile && data?.profile_edit_notice && (
                <p className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-xs text-indigo-400">
                  {data.profile_edit_notice}
                </p>
              )}

              <div className="grid gap-2.5 sm:grid-cols-2">
                <GlossyInput
                  label="Name / Username (Locked)"
                  value={data?.display_name || data?.username || ""}
                  disabled
                  className="opacity-70"
                />
                <GlossyInput
                  label="Email Address (Locked)"
                  value={data?.email || ""}
                  disabled
                  className="opacity-70"
                />
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                <GlossyInput
                  label="Profession"
                  placeholder="e.g. Physics Researcher, Python Developer"
                  value={profession}
                  disabled={!data?.can_edit_profile}
                  onChange={(e) => setProfession(e.target.value)}
                />
                <GlossyInput
                  label="Location (Where you live)"
                  placeholder="e.g. Dhaka, Bangladesh"
                  value={location}
                  disabled={!data?.can_edit_profile}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>

              <GlossyInput
                label="Interested Topics"
                placeholder="e.g. Quantum Mechanics, SciPy, Machine Learning"
                value={interestField}
                disabled={!data?.can_edit_profile}
                onChange={(e) => setInterestField(e.target.value)}
              />

              <GlossyTextarea
                label="Short Bio"
                rows={2}
                placeholder="Tell a little about yourself..."
                value={bio}
                disabled={!data?.can_edit_profile}
                onChange={(e) => setBio(e.target.value)}
              />

              {data?.can_edit_profile && (
                <div className="flex justify-end">
                  <GlossyButton type="submit" disabled={saving} className="min-h-[36px] px-4 py-1.5 text-xs">
                    <Save className="h-3.5 w-3.5" />
                    <span>{saving ? "Saving..." : "Save Profile"}</span>
                  </GlossyButton>
                </div>
              )}
            </form>
          )}

          {tab === "bookmarks" && (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {(data?.bookmarked_posts || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  You have not bookmarked any blog posts yet.
                </p>
              ) : (
                data!.bookmarked_posts.map((post) => (
                  <div
                    key={post.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-xs"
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
                      <p className="text-[11px] text-[var(--text-muted)]">{post.reading_time_minutes} min read</p>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleRemoveBookmark(post.slug)}
                      title="Remove bookmark"
                      className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === "activity" && (
            <div className="max-h-72 space-y-4 overflow-y-auto pr-1">
              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase text-[var(--blog-accent-alt)]">
                  <Heart className="h-3.5 w-3.5" /> Interested / Liked Articles ({data?.liked_posts.length ?? 0})
                </h4>
                {(data?.liked_posts || []).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No liked articles yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {data!.liked_posts.map((post) => (
                      <Link
                        key={`like_${post.id}`}
                        href={`/blog/${post.slug}`}
                        onClick={onClose}
                        className="blog-hover flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs transition"
                      >
                        <span className="truncate font-semibold text-[var(--text-heading)]">{post.title}</span>
                        <span className="shrink-0 text-[10px] text-[var(--blog-accent)]">{post.category?.name}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase text-[var(--blog-accent)]">
                  <BookOpen className="h-3.5 w-3.5" /> Recently Read Articles ({data?.read_history.length ?? 0})
                </h4>
                {(data?.read_history || []).length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No reading history recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {data!.read_history.map((post) => (
                      <Link
                        key={`read_${post.id}`}
                        href={`/blog/${post.slug}`}
                        onClick={onClose}
                        className="blog-hover flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-xs transition"
                      >
                        <span className="truncate font-semibold text-[var(--text-heading)]">{post.title}</span>
                        <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                          {post.reading_time_minutes} min
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </BottomSheetModal>
  );
}
