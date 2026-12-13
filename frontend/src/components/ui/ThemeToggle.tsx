"use client";

import React, { useEffect } from "react";
import { Moon, Sun } from "lucide-react";
import { setScopedTheme, useAppDispatch, useAppSelector } from "@/store/store";

export function ScopedThemeWrapper({
  scope,
  defaultTheme = "dark",
  children,
}: {
  scope: "blog" | "lms";
  defaultTheme?: "dark" | "light";
  children: React.ReactNode;
}) {
  const dispatch = useAppDispatch();
  const mode = useAppSelector((s) => s.theme[scope]);

  useEffect(() => {
    const saved = window.localStorage.getItem(`pv2_theme_${scope}`);
    if (saved === "dark" || saved === "light") {
      dispatch(setScopedTheme({ scope, mode: saved }));
    } else {
      dispatch(setScopedTheme({ scope, mode: defaultTheme }));
    }
  }, [scope, defaultTheme, dispatch]);

  return (
    <div
      data-theme={mode}
      className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-prose)] transition-colors duration-200"
    >
      {children}
    </div>
  );
}

export function ThemeToggle({ scope }: { scope: "blog" | "lms" }) {
  const dispatch = useAppDispatch();
  const mode = useAppSelector((s) => s.theme[scope]);

  const toggle = () => {
    const next = mode === "dark" ? "light" : "dark";
    window.localStorage.setItem(`pv2_theme_${scope}`, next);
    dispatch(setScopedTheme({ scope, mode: next }));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${mode === "dark" ? "Light" : "Dark"} mode`}
      className="flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--text-heading)] transition hover:border-orange-500"
    >
      {mode === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
      <span className="hidden sm:inline">{mode === "dark" ? "Light" : "Dark"}</span>
    </button>
  );
}
