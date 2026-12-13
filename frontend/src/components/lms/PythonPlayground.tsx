"use client";

import React, { useState } from "react";
import { Play, RotateCcw, Server, Cpu } from "lucide-react";
import { GlossyButton } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
import { setAuthModalOpen, useAppDispatch, useAppSelector } from "@/store/store";

declare global {
  interface Window {
    loadPyodide?: (opts?: { indexURL?: string }) => Promise<{
      runPythonAsync: (code: string) => Promise<unknown>;
      setStdout: (opts: { batched: (msg: string) => void }) => void;
    }>;
    __pv2PyodideInstance?: {
      runPythonAsync: (code: string) => Promise<unknown>;
      setStdout: (opts: { batched: (msg: string) => void }) => void;
    };
  }
}

export function PythonPlayground({
  initialCode = "import math\n\n# Python 3 Scientific Playground\nfor n in range(1, 5):\n    print(f'n={n}, E_n={n**2 * math.pi**2 / 2:.3f}')",
}: {
  initialCode?: string;
}) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);

  const [code, setCode] = useState(initialCode);
  const [mode, setMode] = useState<"sandbox" | "pyodide">("sandbox");
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [plots, setPlots] = useState<string[]>([]);
  const [running, setRunning] = useState(false);

  const runServerSandbox = async () => {
    if (!user) {
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ ok: boolean; stdout: string; stderr: string; plots: string[] }>(
      "/api/v1/lms/playground/execute/",
      { method: "POST", body: JSON.stringify({ code, runtime_identifier: "python3-scientific" }) }
    );
    setStdout(res.data.stdout || "");
    setStderr(res.data.stderr || "");
    setPlots(res.data.plots || []);
  };

  const runPyodide = async () => {
    try {
      if (!window.__pv2PyodideInstance) {
        if (!window.loadPyodide) {
          await new Promise<void>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/pyodide.js";
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Failed to load Pyodide WebAssembly runtime."));
            document.head.appendChild(script);
          });
        }
        window.__pv2PyodideInstance = await window.loadPyodide!({
          indexURL: "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/",
        });
      }
      const chunks: string[] = [];
      window.__pv2PyodideInstance.setStdout({ batched: (m) => chunks.push(m) });
      await window.__pv2PyodideInstance.runPythonAsync(code);
      setStdout(chunks.join("\n"));
      setStderr("");
      setPlots([]);
    } catch (err) {
      setStderr(err instanceof Error ? err.message : "Pyodide execution failed.");
    }
  };

  const handleRun = async () => {
    setRunning(true);
    setStderr("");
    if (mode === "pyodide") {
      await runPyodide();
    } else {
      await runServerSandbox();
    }
    setRunning(false);
  };

  return (
    <div className="glass-surface overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            Python 3 Scientific Stack
          </span>
          <div className="flex rounded-xl border border-[var(--border-subtle)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setMode("sandbox")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                mode === "sandbox" ? "bg-emerald-600 text-white" : "text-[var(--text-muted)]"
              }`}
            >
              <Server className="h-3 w-3" /> Server Sandbox
            </button>
            <button
              type="button"
              onClick={() => setMode("pyodide")}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 ${
                mode === "pyodide" ? "bg-orange-500 text-white" : "text-[var(--text-muted)]"
              }`}
            >
              <Cpu className="h-3 w-3" /> Browser WASM
            </button>
          </div>
        </div>
        <div className="flex gap-2">
          <GlossyButton variant="secondary" onClick={() => setCode(initialCode)} className="min-h-[36px] px-3 py-1 text-xs">
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </GlossyButton>
          <GlossyButton variant="emerald" onClick={handleRun} disabled={running} className="min-h-[36px] px-4 py-1 text-xs">
            <Play className="h-3.5 w-3.5" />
            <span>{running ? "Running..." : "Run Code"}</span>
          </GlossyButton>
        </div>
      </div>

      <div className="grid divide-y divide-[var(--border-subtle)] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          rows={14}
          spellCheck={false}
          className="w-full resize-y bg-[var(--surface-subtle)] p-4 font-mono text-xs leading-relaxed text-[var(--text-heading)] focus:outline-none sm:text-sm"
        />
        <div className="min-h-[260px] space-y-3 bg-[var(--bg-canvas)] p-4">
          <p className="text-xs font-semibold uppercase text-[var(--text-muted)]">Console Output & Plots</p>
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
            <p className="text-xs text-[var(--text-muted)]">Run Python code to view stdout or Matplotlib charts here.</p>
          )}
          {plots.map((src, i) => (
            <img key={i} src={src} alt={`Plot ${i + 1}`} className="w-full rounded-xl border border-[var(--border-subtle)] bg-white p-1" />
          ))}
        </div>
      </div>
    </div>
  );
}
