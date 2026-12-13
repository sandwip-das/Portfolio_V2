"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { setScopedTheme, useAppDispatch, useAppSelector } from "@/store/store";

const ThemeScopeContext = createContext<{
  mode: "dark" | "light";
  toggle: () => void;
} | null>(null);

export type ThemeScope = "blog" | "lms" | "admin";

function writeThemeCookie(scope: ThemeScope, mode: "dark" | "light") {
  document.cookie = `pv2_theme_${scope}=${mode}; path=/; max-age=31536000; SameSite=Lax`;
}

export function ScopedThemeWrapper({
  scope,
  defaultTheme = "dark",
  children,
}: {
  scope: ThemeScope;
  defaultTheme?: "dark" | "light";
  children: React.ReactNode;
}) {
  const dispatch = useAppDispatch();
  const storeMode = useAppSelector((s) => s.theme[scope]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(`pv2_theme_${scope}`);
    const resolved: "dark" | "light" =
      saved === "dark" || saved === "light" ? saved : defaultTheme;
    if (saved !== resolved) {
      window.localStorage.setItem(`pv2_theme_${scope}`, resolved);
    }
    writeThemeCookie(scope, resolved);
    dispatch(setScopedTheme({ scope, mode: resolved }));
    setHydrated(true);
  }, [scope, defaultTheme, dispatch]);

  const activeMode = hydrated ? storeMode : defaultTheme;
  const containerId = `pv2-theme-${scope}`;

  const toggle = () => {
    const next: "dark" | "light" = activeMode === "dark" ? "light" : "dark";
    window.localStorage.setItem(`pv2_theme_${scope}`, next);
    writeThemeCookie(scope, next);
    const el = document.getElementById(containerId);
    if (el) el.setAttribute("data-theme", next);
    dispatch(setScopedTheme({ scope, mode: next }));
  };

  // Run synchronously before paint if localStorage already has a saved preference
  const prePaintScript = `(function(){try{var s=localStorage.getItem('pv2_theme_${scope}');if(s==='dark'||s==='light'){var el=document.getElementById('${containerId}');if(el)el.setAttribute('data-theme',s);document.cookie='pv2_theme_${scope}='+s+'; path=/; max-age=31536000; SameSite=Lax';}}catch(e){}})();`;

  return (
    <ThemeScopeContext.Provider value={{ mode: activeMode, toggle }}>
      <div
        id={containerId}
        data-theme={activeMode}
        suppressHydrationWarning
        className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-prose)]"
      >
        <script dangerouslySetInnerHTML={{ __html: prePaintScript }} />
        {children}
      </div>
    </ThemeScopeContext.Provider>
  );
}

export function ThemeToggle({ scope }: { scope: ThemeScope }) {
  const ctx = useContext(ThemeScopeContext);
  const dispatch = useAppDispatch();
  const storeMode = useAppSelector((s) => s.theme[scope]);

  const currentMode = ctx ? ctx.mode : storeMode;

  const handleToggle = () => {
    if (ctx) {
      ctx.toggle();
      return;
    }
    const next = storeMode === "dark" ? "light" : "dark";
    window.localStorage.setItem(`pv2_theme_${scope}`, next);
    writeThemeCookie(scope, next);
    dispatch(setScopedTheme({ scope, mode: next }));
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={`Switch to ${currentMode === "dark" ? "Light" : "Dark"} mode`}
      className="flex h-10 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--text-heading)] transition hover:border-orange-500"
    >
      {currentMode === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-700" />}
      <span className="hidden sm:inline">{currentMode === "dark" ? "Light" : "Dark"}</span>
    </button>
  );
}
