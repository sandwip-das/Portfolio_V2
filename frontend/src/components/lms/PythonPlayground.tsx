"use client";

import React, { useEffect, useState } from "react";
import { Lock, Play, RotateCcw } from "lucide-react";
import { GlossyButton } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
import { setAuthModalOpen, useAppDispatch, useAppSelector } from "@/store/store";

export function PythonPlayground({
  initialCode = "import math\n\nfor n in range(1, 5):\n    print(f'n={n}, value={n**2 * math.pi:.3f}')",
}: {
  initialCode?: string;
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const lmsUser = user && (user.has_lms_access ?? true) ? user : null;

  const [code, setCode] = useState(initialCode);
  const [runtimeId, setRuntimeId] = useState("python3-scientific");
  const [languages, setLanguages] = useState<Array<{ id: number; name: string; runtime_identifier: string }>>([]);
  const [mobilePane, setMobilePane] = useState<"editor" | "output">("editor");
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [plots, setPlots] = useState<string[]>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setCode(initialCode);
  }, [initialCode]);

  useEffect(() => {
    void apiRequest<{
      languages?: Array<{ id: number; name: string; runtime_identifier: string }>;
    }>("/api/v1/lms/bootstrap/").then((res) => {
      if (res.ok && res.data.languages?.length) {
        setLanguages(res.data.languages);
        setRuntimeId(res.data.languages[0].runtime_identifier);
      }
    });
  }, []);

  const handleRun = async () => {
    if (!lmsUser) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    setRunning(true);
    setStdout("");
    setStderr("");
    setPlots([]);

    const res = await apiRequest<{ ok: boolean; stdout?: string; stderr?: string; plots?: string[]; detail?: string }>(
      "/api/v1/lms/playground/execute/",
      { method: "POST", body: JSON.stringify({ code, runtime_identifier: runtimeId }) }
    );
    if (!res.ok) {
      if (res.status === 401) dispatch(setAuthModalOpen(true));
      setStdout(res.data.stdout || "");
      setPlots(res.data.plots || []);
      setStderr(res.data.detail || res.data.stderr || `Unable to run code (${res.status}).`);
      setMobilePane("output");
      setRunning(false);
      return;
    }
    setStdout(res.data.stdout || "");
    setStderr(res.data.stderr || "");
    setPlots(res.data.plots || []);
    setMobilePane("output");
    setRunning(false);
  };

  if (!lmsUser) {
    return (
      <div className="glass-surface space-y-4 rounded-xl border border-[var(--border-subtle)] p-8 text-center">
        <Lock className="mx-auto h-8 w-8 text-[var(--lms-primary,#059669)]" />
        <p className="text-sm font-semibold text-[var(--text-heading)]">
          Sign in with your learner account to run course code examples.
        </p>
        <GlossyButton onClick={() => dispatch(setAuthModalOpen(true))}>Sign In to Continue</GlossyButton>
      </div>
    );
  }

  return (
    <div className="glass-surface overflow-hidden rounded-xl border border-[var(--border-subtle)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2">
          <label htmlFor="lms-code-language" className="text-xs font-semibold text-[var(--text-heading)]">
            Language:
          </label>
          <select
            id="lms-code-language"
            value={runtimeId}
            onChange={(e) => setRuntimeId(e.target.value)}
            className="glossy-field rounded-md px-2.5 py-1 text-xs font-medium"
          >
            {languages.length > 0 ? (
              languages.map((l) => (
                <option key={l.id} value={l.runtime_identifier}>
                  {l.name}
                </option>
              ))
            ) : (
              <option value="python3-scientific">Python</option>
            )}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <GlossyButton
            type="button"
            variant="secondary"
            onClick={() => {
              setCode(initialCode);
              setStdout("");
              setStderr("");
              setPlots([]);
            }}
            className="min-h-[34px] rounded-md px-3 py-1 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </GlossyButton>
          <GlossyButton
            type="button"
            variant="emerald"
            onClick={() => void handleRun()}
            disabled={running}
            className="min-h-[34px] rounded-md px-4 py-1 text-xs"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? "Running..." : "Run"}</span>
          </GlossyButton>
        </div>
      </div>

      <div className="flex border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane("editor")}
          className={`flex-1 py-2 text-xs font-semibold ${
            mobilePane === "editor"
              ? "border-b-2 border-[var(--lms-primary,#059669)] text-[var(--lms-primary,#059669)]"
              : "text-[var(--text-muted)]"
          }`}
        >
          Input
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("output")}
          className={`flex-1 py-2 text-xs font-semibold ${
            mobilePane === "output"
              ? "border-b-2 border-[var(--lms-primary,#059669)] text-[var(--lms-primary,#059669)]"
              : "text-[var(--text-muted)]"
          }`}
        >
          Output {plots.length > 0 ? `(${plots.length} plot${plots.length > 1 ? "s" : ""})` : ""}
        </button>
      </div>

      <div className="grid divide-y divide-[var(--border-subtle)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          rows={14}
          spellCheck={false}
          aria-label="Python code editor"
          className={`${mobilePane === "output" ? "hidden lg:block" : "block"} w-full resize-y bg-[var(--surface-subtle)] p-4 font-mono text-xs leading-relaxed text-[var(--text-heading)] focus:outline-none sm:text-sm`}
        />
        <div className={`${mobilePane === "editor" ? "hidden lg:block" : "block"} min-h-[260px] space-y-3 bg-[var(--bg-canvas)] p-4`}>
          <p className="text-xs font-semibold uppercase text-[var(--text-muted)]">Output</p>
          {stdout && (
            <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs text-emerald-400">
              {stdout}
            </pre>
          )}
          {stderr && (
            <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs text-rose-400">
              {stderr}
            </pre>
          )}
          {!stdout && !stderr && !plots.length && (
            <p className="text-xs text-[var(--text-muted)]">Run your code to view output here.</p>
          )}
          {plots.map((src, i) => (
            <img key={i} src={src} alt={`Output plot ${i + 1}`} className="w-full rounded-lg border border-[var(--border-subtle)] bg-white p-1" />
          ))}
        </div>
      </div>
    </div>
  );
}
