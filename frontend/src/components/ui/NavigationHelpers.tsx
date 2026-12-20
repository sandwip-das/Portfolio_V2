"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, MoreVertical, X } from "lucide-react";

export function SliderCarousel({
  children,
  title,
  autoPlayMs = 0,
  itemClassName = "w-[88%] shrink-0 snap-start sm:w-[48%] lg:w-[32%]",
}: {
  children: React.ReactNode[];
  title?: string;
  autoPlayMs?: number;
  itemClassName?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const total = React.Children.count(children);

  const scrollByCard = (dir: number) => {
    const el = containerRef.current;
    if (!el) return;
    if (dir > 0 && el.scrollLeft + el.clientWidth >= el.scrollWidth - 8) {
      el.scrollTo({ left: 0, behavior: "smooth" });
      return;
    }
    const width = el.clientWidth;
    el.scrollBy({ left: dir * Math.max(280, width * 0.8), behavior: "smooth" });
  };

  useEffect(() => {
    if (!autoPlayMs || paused || total <= 1) return;
    const timer = setInterval(() => scrollByCard(1), autoPlayMs);
    return () => clearInterval(timer);
  }, [autoPlayMs, paused, total]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el || total <= 1) return;
    const maxScroll = Math.max(1, el.scrollWidth - el.clientWidth);
    const ratio = el.scrollLeft / maxScroll;
    setActiveIdx(Math.min(total - 1, Math.round(ratio * (total - 1))));
  };

  return (
    <div
      className="space-y-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="flex items-center justify-between">
        {title ? <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{title}</span> : <span />}
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Previous slide"
            onClick={() => scrollByCard(-1)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-heading)] transition hover:border-orange-500"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Next slide"
            onClick={() => scrollByCard(1)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-heading)] transition hover:border-orange-500"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 scrollbar-none"
      >
        {React.Children.map(children, (child, idx) => (
          <div key={idx} className={itemClassName}>
            {child}
          </div>
        ))}
      </div>
      {total > 1 && (
        <div className="flex justify-center gap-1.5 pt-1">
          {Array.from({ length: Math.min(total, 8) }).map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${
                i === activeIdx % 8 ? "w-5 bg-orange-400" : "w-1.5 bg-white/20"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function BottomSheetModal({
  open,
  onClose,
  title,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`glass-surface max-h-[92vh] w-full overflow-y-auto rounded-t-2xl p-4 text-[var(--text-prose)] sm:rounded-xl sm:p-5 ${maxWidth}`}
      >
        <div className="mb-3 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2.5">
          <h3 className="text-base font-bold text-[var(--text-heading)] sm:text-lg">{title}</h3>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-heading)] transition hover:bg-[var(--surface-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ThreeDotMenu({
  actions,
}: {
  actions: Array<{ label: string; onClick: () => void; danger?: boolean }>;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-label="More options"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-heading)]"
      >
        <MoreVertical className="h-4 w-4" />
      </button>
      {open && (
        <div className="glass-surface absolute right-0 z-40 mt-2 min-w-[180px] rounded-xl p-1.5 shadow-2xl">
          {actions.map((act) => (
            <button
              key={act.label}
              type="button"
              onClick={() => {
                setOpen(false);
                act.onClick();
              }}
              className={`flex min-h-[40px] w-full items-center rounded-lg px-3 py-2 text-left text-sm transition hover:bg-white/10 ${
                act.danger ? "text-rose-400" : "text-[var(--text-heading)]"
              }`}
            >
              {act.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
