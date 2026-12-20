"use client";

import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function GlassCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`glass-surface rounded-xl p-3.5 sm:p-4 ${className}`}>{children}</div>;
}

export function GlossyButton({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "emerald" | "danger" | "ghost";
}) {
  const styles: Record<string, string> = {
    primary:
      "bg-gradient-to-r from-orange-500 to-pink-500 text-white shadow-sm shadow-orange-500/20 hover:brightness-110",
    secondary:
      "border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-heading)] hover:border-orange-400/60",
    emerald:
      "bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm shadow-emerald-600/20",
    danger:
      "bg-rose-600 hover:bg-rose-500 text-white",
    ghost:
      "hover:bg-[var(--surface-subtle)] text-[var(--text-prose)]",
  };
  return (
    <button
      {...props}
      className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55 ${styles[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function GlossyInput({
  label,
  className = "",
  type,
  showPasswordToggle = true,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  showPasswordToggle?: boolean;
}) {
  const [revealed, setRevealed] = useState(false);
  const isPasswordField = type === "password" && showPasswordToggle;
  const resolvedType = isPasswordField ? (revealed ? "text" : "password") : type;

  return (
    <label className="block space-y-1">
      {label && <span className="block text-xs font-medium text-[var(--text-muted)]">{label}</span>}
      <div className="relative">
        <input
          {...props}
          type={resolvedType}
          className={`glossy-field min-h-[38px] w-full rounded-lg px-3 py-1.5 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)] ${
            isPasswordField ? "pr-9" : ""
          } ${className}`}
        />
        {isPasswordField && (
          <button
            type="button"
            tabIndex={-1}
            aria-label={revealed ? "Hide password" : "Show password"}
            onClick={() => setRevealed((prev) => !prev)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] transition hover:text-[var(--text-heading)]"
          >
            {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
    </label>
  );
}

export const GlossyTextarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }
>(function GlossyTextarea({ label, className = "", ...props }, ref) {
  return (
    <label className="block space-y-1">
      {label && <span className="block text-xs font-medium text-[var(--text-muted)]">{label}</span>}
      <textarea
        ref={ref}
        {...props}
        className={`glossy-field w-full rounded-lg px-3 py-1.5 text-sm placeholder:text-xs placeholder:text-[var(--text-muted)] ${className}`}
      />
    </label>
  );
});

export function GlossySelect({
  label,
  className = "",
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block space-y-1">
      {label && <span className="block text-xs font-medium text-[var(--text-muted)]">{label}</span>}
      <select
        {...props}
        className={`glossy-field min-h-[38px] w-full rounded-lg px-3 py-1.5 text-sm ${className}`}
      >
        {children}
      </select>
    </label>
  );
}

export function ProgressBar({
  value,
  label,
}: {
  value: number;
  label?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
          <span>{label}</span>
          <span className="text-[var(--text-heading)]">{clamped.toFixed(0)}%</span>
        </div>
      )}
      <div className="h-2.5 w-full overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-orange-500 to-pink-500 transition-all duration-500"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
