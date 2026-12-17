"use client";

import React, { useMemo, useState } from "react";
import katex from "katex";
import { Check, Copy, ChevronLeft, ChevronRight, Play } from "lucide-react";
import type { PositionedImageDTO } from "@/lib/types";

export interface InlineCodeExampleDTO {
  id: number;
  block_type?: "playground" | "code" | "text";
  title: string;
  description?: string;
  starter_code: string;
  is_runnable?: boolean;
  insert_after_paragraph?: number;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function renderMathInHtml(htmlSegment: string): string {
  // Replace display math $$...$$ and inline $...$ safely using KaTeX
  let output = htmlSegment.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    try {
      return `<div class="my-3 overflow-x-auto py-1">${katex.renderToString(expr.trim(), {
        displayMode: true,
        throwOnError: false,
      })}</div>`;
    } catch {
      return expr;
    }
  });
  output = output.replace(/\$([^$\n]+?)\$/g, (_, expr: string) => {
    try {
      return katex.renderToString(expr.trim(), { displayMode: false, throwOnError: false });
    } catch {
      return expr;
    }
  });
  return output;
}

const SIZE_CLASSES: Record<string, string> = {
  small: "max-w-xs",
  medium: "max-w-lg",
  large: "max-w-3xl",
  full: "w-full",
};

function ImageGroupBlock({ images }: { images: PositionedImageDTO[] }) {
  const [carouselIdx, setCarouselIdx] = useState(0);
  if (!images.length) return null;

  const first = images[0];
  const align = first.position_alignment;

  if (align === "carousel" && images.length > 1) {
    const active = images[carouselIdx % images.length];
    const radius = active.rounded_corners === false ? "rounded-none" : "rounded-xl";
    return (
      <figure className={`my-5 overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 ${radius}`}>
        <div className="relative">
          <img src={active.image} alt={active.alt_text || active.caption} className={`max-h-96 w-full object-cover ${radius}`} />
          <div className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{active.caption}</span>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => setCarouselIdx((i) => (i - 1 + images.length) % images.length)}
                className="rounded-lg border border-[var(--border-subtle)] p-1.5"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={() => setCarouselIdx((i) => (i + 1) % images.length)}
                className="rounded-lg border border-[var(--border-subtle)] p-1.5"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </figure>
    );
  }

  if (align === "grid_2col" || align === "grid_4col") {
    const cols = align === "grid_4col" ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-1 sm:grid-cols-2";
    return (
      <div className={`my-5 grid gap-3 ${cols}`}>
        {images.map((img) => {
          const radius = img.rounded_corners === false ? "rounded-none" : "rounded-xl";
          return (
            <figure key={img.id} className={`overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2 ${radius}`}>
              <img src={img.image} alt={img.alt_text || img.caption} className={`h-48 w-full object-cover ${radius}`} />
              {img.caption && <figcaption className="mt-1.5 text-center text-xs italic text-[var(--text-muted)]">{img.caption}</figcaption>}
            </figure>
          );
        })}
      </div>
    );
  }

  return (
    <div className="my-5 space-y-4">
      {images.map((img) => {
        const sizeCls = SIZE_CLASSES[img.display_size] || "w-full";
        const floatClass =
          align === "left_float"
            ? "md:float-left md:mr-6 md:mb-4 md:w-2/5"
            : align === "right_float"
            ? "md:float-right md:ml-6 md:mb-4 md:w-2/5"
            : align === "center"
            ? `mx-auto ${sizeCls}`
            : align === "full_width"
            ? "w-full"
            : sizeCls;
        const radius = img.rounded_corners === false ? "rounded-none" : "rounded-xl";
        return (
          <figure key={img.id} className={`${floatClass} overflow-hidden border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2 ${radius}`}>
            <img src={img.image} alt={img.alt_text || img.caption} className={`w-full object-cover ${radius}`} />
            {img.caption && <figcaption className="mt-2 text-center text-xs italic text-[var(--text-muted)]">{img.caption}</figcaption>}
          </figure>
        );
      })}
    </div>
  );
}

export function CodeSnippetCard({ title, code }: { title?: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <div className="my-4 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2 text-xs text-[var(--text-muted)]">
        <span className="font-semibold text-[var(--text-heading)]">{title || "Code Snippet"}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 hover:bg-white/10"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[var(--text-prose)] sm:text-sm">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function injectHeadingAnchors(htmlChunk: string, baseOffset: number): string {
  let localCount = baseOffset;
  return htmlChunk.replace(/<(h2|h3)([^>]*)>/gi, (_, tag: string, attrs: string) => {
    localCount += 1;
    if (/id\s*=/.test(attrs)) return `<${tag}${attrs}>`;
    return `<${tag}${attrs} id="sec-${localCount}">`;
  });
}

function renderChunkSegments(
  htmlChunk: string,
  enableMath: boolean,
  isFirstWithDropCap: boolean,
  paragraphSpacing?: string
) {
  const preRegex = /<pre[^>]*>\s*(?:<code[^>]*>)?([\s\S]*?)(?:<\/code>)?\s*<\/pre>/gi;
  const parts: Array<{ kind: "html" | "code"; value: string }> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = preRegex.exec(htmlChunk)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ kind: "html", value: htmlChunk.slice(lastIndex, match.index) });
    }
    const rawCode = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, ""));
    parts.push({ kind: "code", value: rawCode.trim() });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < htmlChunk.length) {
    parts.push({ kind: "html", value: htmlChunk.slice(lastIndex) });
  }

  return parts.map((part, pIdx) => {
    if (part.kind === "code") {
      return <CodeSnippetCard key={`code_${pIdx}`} code={part.value} />;
    }
    const processed = enableMath ? renderMathInHtml(part.value) : part.value;
    return (
      <div
        key={`html_${pIdx}`}
        style={paragraphSpacing ? { marginBottom: paragraphSpacing } : undefined}
        className={
          isFirstWithDropCap && pIdx === 0
            ? "first-letter:float-left first-letter:mr-2 first-letter:text-4xl first-letter:font-bold first-letter:text-orange-500"
            : ""
        }
        dangerouslySetInnerHTML={{ __html: processed }}
      />
    );
  });
}

function LessonExampleCard({
  example,
  onTryIt,
  flat = false,
}: {
  example: InlineCodeExampleDTO;
  onTryIt?: (code: string) => void;
  flat?: boolean;
}) {
  const mode = example.block_type || (example.is_runnable === false ? "code" : "playground");
  return (
    <div
      className={`${
        flat
          ? "rounded-lg lg:rounded-l-none border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 sm:px-6 sm:py-5"
          : "my-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 sm:p-5"
      }`}
    >
      <h3 className="mb-1.5 text-lg font-semibold text-[var(--text-heading)]">
        {example.title || (mode === "text" ? "Note" : "Example")}
      </h3>
      {example.description && (
        <p className="mb-2.5 text-sm leading-relaxed text-[var(--text-prose)]">{example.description}</p>
      )}
      {mode !== "text" && example.starter_code && (
        <pre className="my-2.5 overflow-x-auto rounded-md border-l-4 border-l-[#04AA6D] bg-[var(--surface-card)] px-3.5 py-3 font-mono text-xs leading-relaxed text-[var(--text-prose)] sm:text-sm">
          <code>{example.starter_code}</code>
        </pre>
      )}
      {mode === "playground" && example.is_runnable !== false && onTryIt && (
        <button
          type="button"
          onClick={() => onTryIt(example.starter_code)}
          className="mt-2 inline-flex items-center gap-1.5 rounded-[5px] bg-[#04AA6D] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#059862]"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>Try it Yourself &raquo;</span>
        </button>
      )}
    </div>
  );
}

export function RichMediaRenderer({
  html,
  images = [],
  codeExamples = [],
  onTryExample,
  enableMath = true,
  enableDropCap = false,
  lineHeightClass = "",
  paragraphSpacing = "",
  flatBlocks = false,
}: {
  html: string;
  images?: PositionedImageDTO[];
  codeExamples?: InlineCodeExampleDTO[];
  onTryExample?: (code: string) => void;
  enableMath?: boolean;
  enableDropCap?: boolean;
  lineHeightClass?: string;
  paragraphSpacing?: string;
  flatBlocks?: boolean;
}) {
  const paragraphs = useMemo(() => {
    const raw = html.split(/(?<=<\/p>|<\/h2>|<\/h3>|<\/pre>)|\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    return raw.length ? raw : [html];
  }, [html]);

  const imagesBySlot = useMemo(() => {
    const map = new Map<number, PositionedImageDTO[]>();
    for (const img of images) {
      const slot = img.insert_after_paragraph || 1;
      const list = map.get(slot) || [];
      list.push(img);
      map.set(slot, list);
    }
    return map;
  }, [images]);

  const examplesBySlot = useMemo(() => {
    const map = new Map<number, InlineCodeExampleDTO[]>();
    for (const ex of codeExamples) {
      const slot = ex.insert_after_paragraph && ex.insert_after_paragraph > 0 ? ex.insert_after_paragraph : 0;
      const list = map.get(slot) || [];
      list.push(ex);
      map.set(slot, list);
    }
    return map;
  }, [codeExamples]);

  const trailingExamples = examplesBySlot.get(0) || [];

  if (flatBlocks) {
    // Group contiguous prose paragraphs with zero interleaved image/example slots into single flat prose containers
    const segments: Array<
      | { kind: "prose"; html: string; first: boolean; key: string }
      | { kind: "images"; images: PositionedImageDTO[]; key: string }
      | { kind: "example"; example: InlineCodeExampleDTO; key: string }
    > = [];
    let buffer: string[] = [];
    let isFirstProse = true;

    const flushBuffer = (suffix: string | number) => {
      if (buffer.length > 0) {
        segments.push({
          kind: "prose",
          html: buffer.join("\n"),
          first: isFirstProse,
          key: `prose_${suffix}`,
        });
        buffer = [];
        isFirstProse = false;
      }
    };

    paragraphs.forEach((chunk, idx) => {
      const paraIndex = idx + 1;
      buffer.push(injectHeadingAnchors(chunk, idx * 10));
      const slotImages = imagesBySlot.get(paraIndex) || [];
      const slotExamples = examplesBySlot.get(paraIndex) || [];
      if (slotImages.length > 0 || slotExamples.length > 0) {
        flushBuffer(paraIndex);
        if (slotImages.length > 0) {
          segments.push({ kind: "images", images: slotImages, key: `imgs_${paraIndex}` });
        }
        slotExamples.forEach((ex) => {
          segments.push({ kind: "example", example: ex, key: `ex_${ex.id}` });
        });
      }
    });
    flushBuffer("tail");
    trailingExamples.forEach((ex) => {
      segments.push({ kind: "example", example: ex, key: `ex_end_${ex.id}` });
    });

    return (
      <>
        {segments.map((seg) => {
          if (seg.kind === "images") {
            return (
              <div
                key={seg.key}
                className="rounded-lg lg:rounded-l-none border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 sm:px-6"
              >
                <ImageGroupBlock images={seg.images} />
              </div>
            );
          }
          if (seg.kind === "example") {
            return <LessonExampleCard key={seg.key} example={seg.example} onTryIt={onTryExample} flat />;
          }
          const processed = enableMath ? renderMathInHtml(seg.html) : seg.html;
          return (
            <div
              key={seg.key}
              className={`prose-reading clearfix rounded-lg lg:rounded-l-none border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-5 sm:px-6 ${lineHeightClass}`}
              dangerouslySetInnerHTML={{ __html: processed }}
            />
          );
        })}
      </>
    );
  }

  return (
    <div className={`prose-reading clearfix ${lineHeightClass}`}>
      {paragraphs.map((chunk, idx) => {
        const paraIndex = idx + 1;
        const anchored = injectHeadingAnchors(chunk, idx * 10);
        const slotImages = imagesBySlot.get(paraIndex) || [];
        const slotExamples = examplesBySlot.get(paraIndex) || [];

        return (
          <React.Fragment key={paraIndex}>
            {renderChunkSegments(anchored, enableMath, idx === 0 && enableDropCap, paragraphSpacing)}
            {slotImages.length > 0 && <ImageGroupBlock images={slotImages} />}
            {slotExamples.map((ex) => (
              <LessonExampleCard key={`ex_${ex.id}`} example={ex} onTryIt={onTryExample} />
            ))}
          </React.Fragment>
        );
      })}
      {trailingExamples.map((ex) => (
        <LessonExampleCard key={`ex_end_${ex.id}`} example={ex} onTryIt={onTryExample} />
      ))}
    </div>
  );
}
