"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  BookMarked,
  ChevronDown,
  ChevronUp,
  Eye,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  Minus,
  PenLine,
  Plus,
  Quote,
  Send,
  Sigma,
  Sparkles,
  Trash2,
} from "lucide-react";
import { BlogReferencesSection } from "@/components/blog/BlogReferencesSection";
import { GlossyButton, GlossyInput, GlossySelect, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { RichMediaRenderer } from "@/components/ui/RichMediaRenderer";
import type { BlogReferenceItem, PositionedImageDTO } from "@/lib/types";

interface OptionItem {
  id: number;
  label: string;
}

interface BlogPostStudioProps {
  editingRecord: Record<string, unknown>;
  formValues: Record<string, unknown>;
  setFormValues: React.Dispatch<React.SetStateAction<Record<string, unknown>>>;
  inlinesState: Record<string, Array<Record<string, unknown>>>;
  setInlinesState: React.Dispatch<React.SetStateAction<Record<string, Array<Record<string, unknown>>>>>;
  pendingFiles: Record<string, File>;
  setPendingFiles: React.Dispatch<React.SetStateAction<Record<string, File>>>;
  pendingInlineFiles: Record<string, File>;
  setPendingInlineFiles: React.Dispatch<React.SetStateAction<Record<string, File>>>;
  categoryOptions: OptionItem[];
  tagOptions: OptionItem[];
  authorOptions: OptionItem[];
  onQuickCreateCategory: (name: string) => Promise<OptionItem | null>;
  onQuickCreateTag: (name: string) => Promise<OptionItem | null>;
  onSubmitPost: (statusOverride: "draft" | "published") => Promise<void>;
  onCancel: () => void;
  onDelete?: () => void;
  saving?: boolean;
}

function slugifyTitle(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function countParagraphsBeforeCursor(content: string, cursorPos: number): number {
  const before = content.slice(0, Math.max(0, cursorPos));
  const blocks = before
    .split(/(?<=<\/p>|<\/h2>|<\/h3>|<\/pre>)|\n\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  return Math.max(1, blocks.length);
}

const ALIGNMENT_OPTIONS: Array<{ value: PositionedImageDTO["position_alignment"]; label: string }> = [
  { value: "center", label: "Center" },
  { value: "full_width", label: "Full Width" },
  { value: "left_float", label: "Left Float" },
  { value: "right_float", label: "Right Float" },
  { value: "grid_2col", label: "2-Col Grid" },
  { value: "grid_4col", label: "4-Col Grid" },
  { value: "carousel", label: "Carousel" },
];

const SIZE_OPTIONS: Array<{ value: PositionedImageDTO["display_size"]; label: string }> = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
  { value: "full", label: "Full" },
];

const REFERENCE_TYPES: Array<{ value: BlogReferenceItem["reference_type"]; label: string }> = [
  { value: "reference", label: "Reference" },
  { value: "source", label: "Original Source" },
  { value: "acknowledgement", label: "Acknowledgement" },
  { value: "copyright", label: "Copyright Credit" },
  { value: "resource", label: "Resource Link" },
];

export function BlogPostStudio({
  editingRecord,
  formValues,
  setFormValues,
  inlinesState,
  setInlinesState,
  pendingFiles,
  setPendingFiles,
  pendingInlineFiles,
  setPendingInlineFiles,
  categoryOptions,
  tagOptions,
  authorOptions,
  onQuickCreateCategory,
  onQuickCreateTag,
  onSubmitPost,
  onCancel,
  onDelete,
  saving = false,
}: BlogPostStudioProps) {
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const inlineImageInputRef = useRef<HTMLInputElement | null>(null);
  const [mobilePane, setMobilePane] = useState<"write" | "preview">("write");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);
  const [showNewCatInput, setShowNewCatInput] = useState(false);
  const [newTagName, setNewTagName] = useState("");
  const [creatingTag, setCreatingTag] = useState(false);
  const [cursorPara, setCursorPara] = useState(1);

  const isEdit = Boolean(editingRecord.id);
  const titleStr = String(formValues.title ?? "");
  const contentStr = String(formValues.content ?? "");
  const selectedCategoryId =
    formValues.category && typeof formValues.category === "object" && "id" in formValues.category
      ? String((formValues.category as { id: number }).id)
      : String(formValues.category ?? "");
  const selectedAuthorId =
    formValues.author && typeof formValues.author === "object" && "id" in formValues.author
      ? String((formValues.author as { id: number }).id)
      : String(formValues.author ?? "");

  const selectedTagIds: number[] = useMemo(() => {
    const raw = formValues.tags;
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) =>
        typeof item === "object" && item !== null && "id" in item
          ? Number((item as { id: number }).id)
          : Number(item)
      )
      .filter((id) => !Number.isNaN(id) && id > 0);
  }, [formValues.tags]);

  // Create & revoke temporary local blob URLs for unsaved cover & inline screenshot previews
  const coverFile = pendingFiles.cover_image;
  const [coverBlobUrl, setCoverBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!coverFile) {
      setCoverBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverBlobUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const [inlineBlobUrls, setInlineBlobUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const nextUrls: Record<string, string> = {};
    for (const [k, file] of Object.entries(pendingInlineFiles)) {
      if (k.startsWith("__inline_blogpostimage_")) {
        nextUrls[k] = URL.createObjectURL(file);
      }
    }
    setInlineBlobUrls(nextUrls);
    return () => {
      Object.values(nextUrls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [pendingInlineFiles]);

  const coverPreviewUrl =
    coverBlobUrl || (typeof formValues.cover_image === "string" ? formValues.cover_image : null);

  const imageRows = inlinesState.blogpostimage || [];
  const referenceRows = inlinesState.blogpostreference || [];

  const paragraphBlocksCount = useMemo(() => {
    const blocks = contentStr
      .split(/(?<=<\/p>|<\/h2>|<\/h3>|<\/pre>)|\n\s*\n/)
      .map((s) => s.trim())
      .filter(Boolean);
    return Math.max(1, blocks.length);
  }, [contentStr]);

  const syncCursorParagraph = () => {
    const el = contentRef.current;
    if (!el) return;
    setCursorPara(countParagraphsBeforeCursor(el.value, el.selectionStart ?? el.value.length));
  };

  const insertSnippet = (before: string, after = "", placeholder = "") => {
    const el = contentRef.current;
    const current = contentStr;
    if (!el) {
      setFormValues((prev) => ({
        ...prev,
        content: `${current}${current ? "\n\n" : ""}${before}${placeholder}${after}`,
      }));
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const selected = current.slice(start, end) || placeholder;
    const updated = `${current.slice(0, start)}${before}${selected}${after}${current.slice(end)}`;
    setFormValues((prev) => ({ ...prev, content: updated }));
    requestAnimationFrame(() => {
      el.focus();
      const nextCursor = start + before.length + selected.length;
      el.setSelectionRange(nextCursor, nextCursor);
      setCursorPara(countParagraphsBeforeCursor(updated, nextCursor));
    });
  };

  const handleTitleChange = (val: string) => {
    setFormValues((prev) => {
      const next: Record<string, unknown> = { ...prev, title: val };
      if (!isEdit && (!prev.slug || prev.slug === slugifyTitle(String(prev.title || "")))) {
        next.slug = slugifyTitle(val);
      }
      return next;
    });
  };

  const handleToggleTag = (tagId: number) => {
    const exists = selectedTagIds.includes(tagId);
    const next = exists ? selectedTagIds.filter((id) => id !== tagId) : [...selectedTagIds, tagId];
    setFormValues((prev) => ({ ...prev, tags: next }));
  };

  const handleCreateCategory = async () => {
    const clean = newCategoryName.trim();
    if (!clean || creatingCat) return;
    setCreatingCat(true);
    const created = await onQuickCreateCategory(clean);
    setCreatingCat(false);
    if (created) {
      setFormValues((prev) => ({ ...prev, category: created.id }));
      setNewCategoryName("");
      setShowNewCatInput(false);
    }
  };

  const handleCreateTag = async () => {
    const clean = newTagName.trim();
    if (!clean || creatingTag) return;
    setCreatingTag(true);
    const created = await onQuickCreateTag(clean);
    setCreatingTag(false);
    if (created) {
      if (!selectedTagIds.includes(created.id)) {
        setFormValues((prev) => ({ ...prev, tags: [...selectedTagIds, created.id] }));
      }
      setNewTagName("");
    }
  };

  const handleAddImageFile = (file: File, targetParagraph: number) => {
    const nextIdx = imageRows.length;
    const newRow: Record<string, unknown> = {
      caption: "",
      alt_text: titleStr ? `${titleStr} illustration` : "Article screenshot",
      insert_after_paragraph: targetParagraph,
      position_alignment: "center",
      display_size: "large",
      rounded_corners: true,
      display_order: nextIdx,
    };
    setInlinesState((prev) => ({
      ...prev,
      blogpostimage: [...(prev.blogpostimage || []), newRow],
    }));
    const fileKey = `__inline_blogpostimage_${nextIdx}_image`;
    setPendingInlineFiles((prev) => ({ ...prev, [fileKey]: file }));
  };

  const handleRemoveImageRow = (idx: number) => {
    const target = imageRows[idx];
    if (target?.id) {
      const next = [...imageRows];
      next[idx] = { ...target, _delete: !target._delete };
      setInlinesState((prev) => ({ ...prev, blogpostimage: next }));
      return;
    }
    const nextRows = imageRows.filter((_, i) => i !== idx);
    setInlinesState((prev) => ({ ...prev, blogpostimage: nextRows }));
    setPendingInlineFiles((prev) => {
      const remapped: Record<string, File> = {};
      for (const [k, f] of Object.entries(prev)) {
        const match = k.match(/^__inline_blogpostimage_(\d+)_image$/);
        if (!match) {
          remapped[k] = f;
          continue;
        }
        const fileIdx = Number(match[1]);
        if (fileIdx === idx) continue;
        const shiftedIdx = fileIdx > idx ? fileIdx - 1 : fileIdx;
        remapped[`__inline_blogpostimage_${shiftedIdx}_image`] = f;
      }
      return remapped;
    });
  };

  const handleUpdateImageRow = (idx: number, patch: Record<string, unknown>) => {
    const next = [...imageRows];
    next[idx] = { ...next[idx], ...patch };
    setInlinesState((prev) => ({ ...prev, blogpostimage: next }));
  };

  const handleAddReference = () => {
    const nextIdx = referenceRows.length;
    setInlinesState((prev) => ({
      ...prev,
      blogpostreference: [
        ...(prev.blogpostreference || []),
        {
          reference_type: "reference",
          title: "",
          url: "",
          note: "",
          display_order: nextIdx,
        },
      ],
    }));
  };

  const handleUpdateReference = (idx: number, patch: Record<string, unknown>) => {
    const next = [...referenceRows];
    next[idx] = { ...next[idx], ...patch };
    setInlinesState((prev) => ({ ...prev, blogpostreference: next }));
  };

  const handleRemoveReference = (idx: number) => {
    const target = referenceRows[idx];
    if (target?.id) {
      const next = [...referenceRows];
      next[idx] = { ...target, _delete: !target._delete };
      setInlinesState((prev) => ({ ...prev, blogpostreference: next }));
    } else {
      setInlinesState((prev) => ({
        ...prev,
        blogpostreference: referenceRows.filter((_, i) => i !== idx),
      }));
    }
  };

  const previewImages: PositionedImageDTO[] = useMemo(
    () =>
      imageRows
        .map((img, idx): PositionedImageDTO | null => {
          if (img._delete) return null;
          const fileKey = `__inline_blogpostimage_${idx}_image`;
          const src = inlineBlobUrls[fileKey] || (typeof img.image === "string" ? img.image : "");
          if (!src) return null;
          return {
            id: Number(img.id || idx + 1),
            image: src,
            caption: String(img.caption || ""),
            alt_text: String(img.alt_text || ""),
            insert_after_paragraph: Number(img.insert_after_paragraph || 1),
            position_alignment: (String(img.position_alignment || "center") as PositionedImageDTO["position_alignment"]),
            display_size: (String(img.display_size || "large") as PositionedImageDTO["display_size"]),
            rounded_corners: img.rounded_corners !== false,
          };
        })
        .filter((x): x is PositionedImageDTO => x !== null),
    [imageRows, inlineBlobUrls]
  );

  const previewReferences: BlogReferenceItem[] = useMemo(
    () =>
      referenceRows
        .filter((r) => !r._delete && String(r.title || "").trim().length > 0)
        .map((r, idx) => ({
          id: Number(r.id || idx + 1),
          title: String(r.title || ""),
          url: String(r.url || ""),
          reference_type: (String(r.reference_type || "reference") as BlogReferenceItem["reference_type"]),
          note: String(r.note || ""),
          display_order: Number(r.display_order ?? idx),
        })),
    [referenceRows]
  );

  const activeLineHeightClass =
    formValues.line_height_preset === "compact"
      ? "leading-normal"
      : formValues.line_height_preset === "relaxed"
      ? "leading-loose"
      : "leading-relaxed";

  return (
    <div className="space-y-4">
      {/* Mobile Write / Live Preview Switcher */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2 lg:hidden">
        <div className="flex gap-1.5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMobilePane("write")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 transition ${
              mobilePane === "write"
                ? "crm-active-blog shadow-sm"
                : "border-transparent text-[var(--text-muted)] hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/12 hover:text-[var(--text-heading)]"
            }`}
          >
            <PenLine className="h-3.5 w-3.5" /> Write Post
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("preview")}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 transition ${
              mobilePane === "preview"
                ? "crm-active-blog shadow-sm"
                : "border-transparent text-[var(--text-muted)] hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/12 hover:text-[var(--text-heading)]"
            }`}
          >
            <Eye className="h-3.5 w-3.5" /> Live Preview
          </button>
        </div>
        <span className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
          Status: <strong className="text-[var(--text-heading)]">{String(formValues.status || "draft")}</strong>
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT PANE: STREAMLINED COMPOSER */}
        <div className={`space-y-4 lg:col-span-7 ${mobilePane === "preview" ? "hidden lg:block" : ""}`}>
          <GlossyInput
            label="Post Title"
            placeholder="Write a clear, engaging article title..."
            value={titleStr}
            onChange={(e) => handleTitleChange(e.target.value)}
            required
          />

          {/* Category + Cover Image */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-end gap-1.5">
                <div className="flex-1">
                  <GlossySelect
                    label="Category"
                    value={selectedCategoryId}
                    onChange={(e) => setFormValues((prev) => ({ ...prev, category: e.target.value }))}
                    required
                  >
                    <option value="">-- Choose Category --</option>
                    {categoryOptions.map((opt) => (
                      <option key={opt.id} value={String(opt.id)}>
                        {opt.label}
                      </option>
                    ))}
                  </GlossySelect>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewCatInput((v) => !v)}
                  title="Quick add new category"
                  className="crm-hover-accent mb-0.5 inline-flex h-[38px] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-semibold text-[var(--crm-blog-accent)] transition"
                >
                  <Plus className="h-3.5 w-3.5" /> New
                </button>
              </div>
              {showNewCatInput && (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    placeholder="New category name..."
                    className="glossy-field flex-1 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                  <GlossyButton
                    type="button"
                    variant="secondary"
                    onClick={() => void handleCreateCategory()}
                    disabled={creatingCat || !newCategoryName.trim()}
                    className="crm-active-blog min-h-[32px] border px-3 py-1 text-xs"
                  >
                    {creatingCat ? "..." : "Add"}
                  </GlossyButton>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--text-muted)]">Cover Image (Optional)</span>
              <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2">
                {coverPreviewUrl && (
                  <img
                    src={coverPreviewUrl}
                    alt="Cover preview"
                    className="h-10 w-14 shrink-0 rounded-lg object-cover"
                  />
                )}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setPendingFiles((prev) => ({ ...prev, cover_image: f }));
                  }}
                  className="block w-full text-[11px] text-[var(--text-prose)]"
                />
              </div>
            </div>
          </div>

          {/* Tags Quick-Picker */}
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-heading)]">
                Tags ({selectedTagIds.length} selected)
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleCreateTag();
                    }
                  }}
                  placeholder="New tag..."
                  className="glossy-field w-32 rounded-lg px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateTag()}
                  disabled={creatingTag || !newTagName.trim()}
                  className="crm-hover-accent rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--crm-blog-accent)] transition disabled:opacity-50"
                >
                  {creatingTag ? "..." : "+ Tag"}
                </button>
              </div>
            </div>
            {tagOptions.length > 0 && (
              <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                {tagOptions.map((tag) => {
                  const active = selectedTagIds.includes(tag.id);
                  return (
                    <button
                      key={tag.id}
                      type="button"
                      onClick={() => handleToggleTag(tag.id)}
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                        active
                          ? "crm-active-blog shadow-sm"
                          : "border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)] hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/12 hover:text-[var(--text-heading)]"
                      }`}
                    >
                      #{tag.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Formatting & Screenshot Toolbar (No raw code editor clutter) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  title="Heading H2 (also added to Table of Contents)"
                  onClick={() => insertSnippet("<h2>", "</h2>", "Section Heading")}
                  className="crm-hover-accent inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1 text-[11px] font-semibold text-[var(--text-heading)] transition"
                >
                  <Heading2 className="h-3.5 w-3.5" /> H2
                </button>
                <button
                  type="button"
                  title="Subheading H3"
                  onClick={() => insertSnippet("<h3>", "</h3>", "Subheading")}
                  className="crm-hover-accent inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1 text-[11px] font-semibold text-[var(--text-heading)] transition"
                >
                  <Heading3 className="h-3.5 w-3.5" /> H3
                </button>
                <button
                  type="button"
                  title="Bold"
                  onClick={() => insertSnippet("<strong>", "</strong>", "bold text")}
                  className="crm-hover-accent rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 text-[var(--text-heading)] transition"
                >
                  <Bold className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Italic"
                  onClick={() => insertSnippet("<em>", "</em>", "italic text")}
                  className="crm-hover-accent rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 text-[var(--text-heading)] transition"
                >
                  <Italic className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Blockquote"
                  onClick={() => insertSnippet("<blockquote>", "</blockquote>", "Key takeaway or quote")}
                  className="crm-hover-accent rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 text-[var(--text-heading)] transition"
                >
                  <Quote className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Bullet List"
                  onClick={() => insertSnippet("<ul>\n  <li>", "</li>\n  <li>Next point</li>\n</ul>", "First point")}
                  className="crm-hover-accent rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 text-[var(--text-heading)] transition"
                >
                  <List className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Insert Link"
                  onClick={() => insertSnippet('<a href="https://" target="_blank" rel="noopener noreferrer">', "</a>", "link label")}
                  className="crm-hover-accent rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-1.5 text-[var(--text-heading)] transition"
                >
                  <Link2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="LaTeX Equation ($...$)"
                  onClick={() => insertSnippet("$", "$", "E = mc^2")}
                  className="crm-hover-accent inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-1 text-[11px] font-semibold text-[var(--text-heading)] transition"
                >
                  <Sigma className="h-3.5 w-3.5" /> Math
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  syncCursorParagraph();
                  inlineImageInputRef.current?.click();
                }}
                className="crm-active-blog inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition hover:brightness-110"
              >
                <ImagePlus className="h-3.5 w-3.5" /> Insert Image / Screenshot (After P{cursorPara})
              </button>
              <input
                ref={inlineImageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handleAddImageFile(file, cursorPara);
                  }
                  e.target.value = "";
                }}
              />
            </div>

            <GlossyTextarea
              ref={contentRef}
              label={`Article Body (${paragraphBlocksCount} blocks detected • separate paragraphs with a blank line or use toolbar)`}
              rows={11}
              placeholder="Write your article here naturally. Leave a blank line between paragraphs—then click 'Insert Image / Screenshot' to place any diagram or code screenshot right after the current paragraph."
              value={contentStr}
              onClick={syncCursorParagraph}
              onKeyUp={syncCursorParagraph}
              onChange={(e) => {
                setFormValues((prev) => ({ ...prev, content: e.target.value }));
                setCursorPara(countParagraphsBeforeCursor(e.target.value, e.target.selectionStart ?? e.target.value.length));
              }}
              required
            />
          </div>

          {/* Uploaded Screenshots & Inline Images */}
          {imageRows.some((r) => !r._delete) && (
            <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-[var(--crm-blog-accent)]">
                  Screenshots &amp; Article Images ({imageRows.filter((r) => !r._delete).length})
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Placed automatically after the paragraph number shown
                </span>
              </div>

              <div className="space-y-2">
                {imageRows.map((img, idx) => {
                  if (img._delete) return null;
                  const fileKey = `__inline_blogpostimage_${idx}_image`;
                  const thumbUrl = inlineBlobUrls[fileKey] || (typeof img.image === "string" ? img.image : null);
                  const paraNum = Number(img.insert_after_paragraph || 1);

                  return (
                    <div
                      key={idx}
                      className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5 text-xs sm:flex-row sm:items-start"
                    >
                      {thumbUrl && (
                        <img
                          src={thumbUrl}
                          alt={String(img.alt_text || "Screenshot")}
                          className="h-16 w-24 shrink-0 rounded-lg border border-[var(--border-subtle)] object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px]">
                            <span className="text-[var(--text-muted)]">After P</span>
                            <button
                              type="button"
                              onClick={() => handleUpdateImageRow(idx, { insert_after_paragraph: Math.max(1, paraNum - 1) })}
                              className="rounded p-0.5 text-[var(--text-heading)] hover:bg-[var(--surface-card)]"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <strong className="px-1 text-[var(--text-heading)]">{paraNum}</strong>
                            <button
                              type="button"
                              onClick={() => handleUpdateImageRow(idx, { insert_after_paragraph: paraNum + 1 })}
                              className="rounded p-0.5 text-[var(--text-heading)] hover:bg-[var(--surface-card)]"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <select
                            value={String(img.position_alignment || "center")}
                            onChange={(e) => handleUpdateImageRow(idx, { position_alignment: e.target.value })}
                            className="glossy-field rounded-lg px-2 py-1 text-[11px]"
                          >
                            {ALIGNMENT_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>

                          <select
                            value={String(img.display_size || "large")}
                            onChange={(e) => handleUpdateImageRow(idx, { display_size: e.target.value })}
                            className="glossy-field rounded-lg px-2 py-1 text-[11px]"
                          >
                            {SIZE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                Size: {opt.label}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleRemoveImageRow(idx)}
                            className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </button>
                        </div>

                        <input
                          type="text"
                          value={String(img.caption || "")}
                          onChange={(e) => handleUpdateImageRow(idx, { caption: e.target.value })}
                          placeholder="Optional image/code screenshot caption..."
                          className="glossy-field w-full rounded-lg px-2.5 py-1 text-xs"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Acknowledgements, Sources & Copyright Footer Manager */}
          <div className="crm-level-3 space-y-3 rounded-xl border p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--crm-blog-accent)]">
                <BookMarked className="h-4 w-4" />
                <span>Acknowledgements, Sources &amp; Copyright Links</span>
              </div>
              <button
                type="button"
                onClick={handleAddReference}
                className="crm-hover-accent inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-heading)] transition"
              >
                <Plus className="h-3 w-3" /> Add Reference / Link
              </button>
            </div>

            <GlossyTextarea
              label="Acknowledgement or Copyright Note (Shown at bottom of post, optional)"
              rows={2}
              placeholder="e.g. Concepts and diagrams adapted from open-source physics notes with attribution below."
              value={String(formValues.acknowledgement_note ?? "")}
              onChange={(e) => setFormValues((prev) => ({ ...prev, acknowledgement_note: e.target.value }))}
            />

            {referenceRows.map((refRow, idx) => {
              if (refRow._delete) return null;
              return (
                <div
                  key={idx}
                  className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={String(refRow.reference_type || "reference")}
                      onChange={(e) => handleUpdateReference(idx, { reference_type: e.target.value })}
                      className="glossy-field rounded-lg px-2 py-1 text-[11px]"
                    >
                      {REFERENCE_TYPES.map((rt) => (
                        <option key={rt.value} value={rt.value}>
                          {rt.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={String(refRow.title || "")}
                      onChange={(e) => handleUpdateReference(idx, { title: e.target.value })}
                      placeholder="Source / Book / Paper / Author title..."
                      className="glossy-field min-w-[180px] flex-1 rounded-lg px-2.5 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveReference(idx)}
                      className="rounded-lg p-1 text-rose-400 hover:bg-rose-500/10"
                      title="Remove reference"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="url"
                      value={String(refRow.url || "")}
                      onChange={(e) => handleUpdateReference(idx, { url: e.target.value })}
                      placeholder="https://source-url.com (optional)"
                      className="glossy-field rounded-lg px-2.5 py-1 text-xs"
                    />
                    <input
                      type="text"
                      value={String(refRow.note || "")}
                      onChange={(e) => handleUpdateReference(idx, { note: e.target.value })}
                      placeholder="Short copyright / license / page note (optional)"
                      className="glossy-field rounded-lg px-2.5 py-1 text-xs"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Collapsible Advanced Layout & SEO (Optional) */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text-heading)]"
            >
              <span>Advanced Layout, Author &amp; SEO Settings (Optional — Smart Defaults Active)</span>
              {advancedOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {advancedOpen && (
              <div className="space-y-3 border-t border-[var(--border-subtle)] p-3.5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <GlossyInput
                    label="URL Slug (Auto from Title if blank)"
                    value={String(formValues.slug ?? "")}
                    onChange={(e) => setFormValues((prev) => ({ ...prev, slug: e.target.value }))}
                    placeholder="auto-generated-slug"
                  />
                  <GlossySelect
                    label="Author (Auto-assigns you if blank)"
                    value={selectedAuthorId}
                    onChange={(e) => setFormValues((prev) => ({ ...prev, author: e.target.value }))}
                  >
                    <option value="">-- Current Logged-in Owner --</option>
                    {authorOptions.map((opt) => (
                      <option key={opt.id} value={String(opt.id)}>
                        {opt.label}
                      </option>
                    ))}
                  </GlossySelect>
                </div>

                <GlossyTextarea
                  label="Custom Excerpt (Auto-generated from opening paragraph if blank)"
                  rows={2}
                  value={String(formValues.excerpt ?? "")}
                  onChange={(e) => setFormValues((prev) => ({ ...prev, excerpt: e.target.value }))}
                  placeholder="Optional summary shown on blog cards..."
                />

                <div className="grid gap-3 sm:grid-cols-3">
                  <GlossySelect
                    label="Reading Width"
                    value={String(formValues.reading_width || "standard")}
                    onChange={(e) => setFormValues((prev) => ({ ...prev, reading_width: e.target.value }))}
                  >
                    <option value="narrow">Narrow (720px)</option>
                    <option value="standard">Standard (820px)</option>
                    <option value="wide">Wide (960px)</option>
                  </GlossySelect>
                  <GlossySelect
                    label="Line Height"
                    value={String(formValues.line_height_preset || "comfortable")}
                    onChange={(e) => setFormValues((prev) => ({ ...prev, line_height_preset: e.target.value }))}
                  >
                    <option value="compact">Compact</option>
                    <option value="comfortable">Comfortable</option>
                    <option value="relaxed">Relaxed</option>
                  </GlossySelect>
                  <GlossyInput
                    label="Paragraph Spacing"
                    value={String(formValues.paragraph_spacing ?? "1.25rem")}
                    onChange={(e) => setFormValues((prev) => ({ ...prev, paragraph_spacing: e.target.value }))}
                  />
                </div>

                <div className="flex flex-wrap gap-5 pt-1 text-xs text-[var(--text-prose)]">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formValues.show_table_of_contents !== false}
                      onChange={(e) =>
                        setFormValues((prev) => ({ ...prev, show_table_of_contents: e.target.checked }))
                      }
                    />
                    Show Table of Contents
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(formValues.enable_drop_cap)}
                      onChange={(e) => setFormValues((prev) => ({ ...prev, enable_drop_cap: e.target.checked }))}
                    />
                    Enable Drop Cap
                  </label>
                </div>

                <GlossyInput
                  label="SEO Meta Description"
                  value={String(formValues.seo_meta_description ?? "")}
                  onChange={(e) =>
                    setFormValues((prev) => ({ ...prev, seo_meta_description: e.target.value }))
                  }
                  placeholder="Optional concise summary for search engines (up to 300 chars)..."
                />
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANE: LIVE READER PREVIEW */}
        <div className={`lg:col-span-5 ${mobilePane === "write" ? "hidden lg:block" : ""}`}>
          <div className="sticky top-0 space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wide text-[var(--crm-blog-accent)]">
                <Eye className="h-3.5 w-3.5" /> Live Reader Preview
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">Exact layout shown on My Blog</span>
            </div>

            <div className="max-h-[62vh] space-y-4 overflow-y-auto pr-1">
              {coverPreviewUrl && (
                <img
                  src={coverPreviewUrl}
                  alt={titleStr || "Cover"}
                  className="max-h-48 w-full rounded-xl object-cover"
                />
              )}
              <h2 className="text-xl font-extrabold leading-tight text-[var(--text-heading)]">
                {titleStr || "Your Blog Title Appears Here"}
              </h2>
              <RichMediaRenderer
                html={contentStr || "<p>Start writing on the left to preview paragraphs, images, and formulas...</p>"}
                images={previewImages}
                enableDropCap={Boolean(formValues.enable_drop_cap)}
                lineHeightClass={activeLineHeightClass}
                paragraphSpacing={String(formValues.paragraph_spacing || "1.25rem")}
              />
              <BlogReferencesSection
                acknowledgementNote={String(formValues.acknowledgement_note ?? "")}
                references={previewReferences}
              />
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM ACTION BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3">
        <div className="flex flex-wrap items-center gap-4">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--text-prose)]">
            <input
              type="checkbox"
              checked={Boolean(formValues.is_featured_on_home)}
              onChange={(e) => setFormValues((prev) => ({ ...prev, is_featured_on_home: e.target.checked }))}
            />
            <Sparkles className="h-3.5 w-3.5 text-[var(--crm-blog-accent)]" />
            <span>Feature on Portfolio Home</span>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GlossyButton type="button" variant="secondary" onClick={onCancel} className="text-xs">
            Cancel
          </GlossyButton>
          {isEdit && onDelete && (
            <GlossyButton type="button" variant="danger" onClick={onDelete} className="text-xs">
              Delete
            </GlossyButton>
          )}
          <GlossyButton
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => void onSubmitPost("draft")}
            className="text-xs"
          >
            Save as Draft
          </GlossyButton>
          <GlossyButton
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => void onSubmitPost("published")}
            className="crm-active-blog border text-xs"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{isEdit && formValues.status === "published" ? "Update Published Post" : "Publish Now"}</span>
          </GlossyButton>
        </div>
      </div>
    </div>
  );
}
