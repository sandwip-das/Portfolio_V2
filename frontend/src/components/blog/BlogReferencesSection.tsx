"use client";

import React from "react";
import { BookMarked, ExternalLink } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassPrimitives";
import type { BlogReferenceItem } from "@/lib/types";

const REFERENCE_TYPE_LABELS: Record<BlogReferenceItem["reference_type"], string> = {
  reference: "Reference",
  source: "Original Source",
  acknowledgement: "Acknowledgement",
  copyright: "Copyright Credit",
  resource: "Resource Link",
};

export function BlogReferencesSection({
  acknowledgementNote,
  references = [],
}: {
  acknowledgementNote?: string | null;
  references?: BlogReferenceItem[];
}) {
  const note = (acknowledgementNote || "").trim();
  const visibleRefs = (references || []).filter((ref) => ref.title && ref.title.trim().length > 0);

  if (!note && visibleRefs.length === 0) {
    return null;
  }

  return (
    <GlassCard className="space-y-3 border-[var(--blog-soft-border)] bg-[var(--surface-subtle)] p-4 sm:p-5">
      <div className="flex items-center gap-2 text-sm font-bold text-[var(--text-heading)]">
        <BookMarked className="h-4 w-4 shrink-0 text-[var(--blog-accent)]" />
        <span>Acknowledgements, Sources &amp; Copyright</span>
      </div>

      {note && (
        <p className="text-xs leading-relaxed text-[var(--text-prose)] sm:text-sm">
          {note}
        </p>
      )}

      {visibleRefs.length > 0 && (
        <ul className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          {visibleRefs.map((item, idx) => {
            const label = REFERENCE_TYPE_LABELS[item.reference_type] || "Reference";
            const safeUrl =
              item.url && /^https?:\/\//i.test(item.url.trim()) ? item.url.trim() : "";

            return (
              <li
                key={item.id ?? `ref_${idx}`}
                className="flex flex-col gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="blog-soft rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                      {label}
                    </span>
                    {safeUrl ? (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[var(--text-heading)] underline-offset-2 hover:text-[var(--blog-accent)] hover:underline"
                      >
                        <span className="break-words">{item.title}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    ) : (
                      <span className="font-semibold text-[var(--text-heading)]">{item.title}</span>
                    )}
                  </div>
                  {item.note && (
                    <p className="text-[11px] text-[var(--text-muted)]">{item.note}</p>
                  )}
                </div>
                {safeUrl && (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 truncate text-[11px] text-[var(--blog-accent)] hover:underline sm:max-w-[220px]"
                  >
                    {safeUrl}
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </GlassCard>
  );
}
