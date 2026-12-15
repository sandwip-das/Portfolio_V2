"use client";

import React, { useEffect, useState } from "react";
import { Play, RotateCcw, Server, Cpu } from "lucide-react";
import { GlossyButton } from "@/components/ui/GlassPrimitives";
import { apiRequest } from "@/lib/clientApi";
import { setAuthModalOpen, useAppDispatch, useAppSelector } from "@/store/store";

const SCIENTIFIC_PRESETS: Array<{ label: string; code: string }> = [
  {
    label: "NumPy + Stats",
    code: "import numpy as np\n\na = np.linspace(0, 10, 5)\nprint('Grid:', a)\nprint('Mean:', np.mean(a), 'Std:', np.std(a))",
  },
  {
    label: "Matplotlib Wave",
    code: "import numpy as np\nimport matplotlib.pyplot as plt\n\nx = np.linspace(0, 2 * np.pi, 100)\nplt.plot(x, np.sin(x), label='sin(x)')\nplt.plot(x, np.cos(x), label='cos(x)')\nplt.title('Quantum Standing Waves')\nplt.legend()\nplt.grid(True)",
  },
  {
    label: "Pandas DataFrame",
    code: "import pandas as pd\n\ndf = pd.DataFrame({'Particle': ['Electron', 'Proton', 'Neutron'], 'Spin': [0.5, 0.5, 0.5]})\nprint(df)",
  },
  {
    label: "SciPy Integrate",
    code: "import numpy as np\nfrom scipy import integrate\n\nres, err = integrate.quad(lambda x: np.exp(-(x**2)), -np.inf, np.inf)\nprint(f'Gaussian integral = {res:.6f} (sqrt(pi)={np.sqrt(np.pi):.6f})')",
  },
];

declare global {
  interface Window {
    loadPyodide?: (opts?: { indexURL?: string }) => Promise<{
      runPythonAsync: (code: string) => Promise<unknown>;
      loadPackage?: (names: string | string[]) => Promise<void>;
      loadPackagesFromImports?: (code: string) => Promise<void>;
      setStdout: (opts: { batched: (msg: string) => void }) => void;
      setStderr?: (opts: { batched: (msg: string) => void }) => void;
    }>;
    __pv2PyodideInstance?: {
      runPythonAsync: (code: string) => Promise<unknown>;
      loadPackage?: (names: string | string[]) => Promise<void>;
      loadPackagesFromImports?: (code: string) => Promise<void>;
      setStdout: (opts: { batched: (msg: string) => void }) => void;
      setStderr?: (opts: { batched: (msg: string) => void }) => void;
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
  const lmsUser = user && (user.has_lms_access ?? true) ? user : null;

  const [code, setCode] = useState(initialCode);
  const [mode, setMode] = useState<"sandbox" | "pyodide">(lmsUser ? "sandbox" : "pyodide");
  const [runtimeId, setRuntimeId] = useState("python3-scientific");
  const [languages, setLanguages] = useState<Array<{ id: number; name: string; runtime_identifier: string }>>([]);
  const [libraries, setLibraries] = useState<Array<{ id: number; display_name: string; package_name: string }>>([]);
  const [mobilePane, setMobilePane] = useState<"editor" | "output">("editor");
  const [stdout, setStdout] = useState("");
  const [stderr, setStderr] = useState("");
  const [plots, setPlots] = useState<string[]>([]);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    setCode(initialCode);
  }, [initialCode]);

  useEffect(() => {
    if (lmsUser) {
      setMode("sandbox");
    }
  }, [lmsUser]);

  useEffect(() => {
    void apiRequest<{
      languages?: Array<{ id: number; name: string; runtime_identifier: string }>;
      python_libraries?: Array<{ id: number; display_name: string; package_name: string }>;
    }>("/api/v1/lms/bootstrap/").then((res) => {
      if (res.ok) {
        if (res.data.languages?.length) {
          setLanguages(res.data.languages);
          setRuntimeId(res.data.languages[0].runtime_identifier);
        }
        if (res.data.python_libraries?.length) {
          setLibraries(res.data.python_libraries);
        }
      }
    });
  }, []);

  const runServerSandbox = async () => {
    if (!lmsUser) {
      setStderr("Sign in with an LMS Learner account to run code on the Server Sandbox (or use Browser WASM).");
      dispatch(setAuthModalOpen(true));
      return;
    }
    const res = await apiRequest<{ ok: boolean; stdout?: string; stderr?: string; plots?: string[]; detail?: string }>(
      "/api/v1/lms/playground/execute/",
      { method: "POST", body: JSON.stringify({ code, runtime_identifier: runtimeId }) }
    );
    if (!res.ok) {
      if (res.status === 401) dispatch(setAuthModalOpen(true));
      setStdout(res.data.stdout || "");
      setPlots(res.data.plots || []);
      setStderr(res.data.detail || res.data.stderr || `Execution failed (${res.status}).`);
      setMobilePane("output");
      return;
    }
    setStdout(res.data.stdout || "");
    setStderr(res.data.stderr || "");
    setPlots(res.data.plots || []);
    setMobilePane("output");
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
      const py = window.__pv2PyodideInstance!;
      if (py.loadPackagesFromImports) {
        await py.loadPackagesFromImports(code);
      }
      const outChunks: string[] = [];
      const errChunks: string[] = [];
      py.setStdout({ batched: (m) => outChunks.push(m) });
      py.setStderr?.({ batched: (m) => errChunks.push(m) });

      const wrappedCode = `
import base64 as _pv2_b64
from io import BytesIO as _pv2_BytesIO
try:
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as _pv2_plt
    _pv2_plt.close('all')
except Exception:
    _pv2_plt = None

${code}

_pv2_plot_list = []
if _pv2_plt is not None:
    for _fnum in _pv2_plt.get_fignums():
        _buf = _pv2_BytesIO()
        _pv2_plt.figure(_fnum).savefig(_buf, format='png', bbox_inches='tight', dpi=120)
        _pv2_plot_list.append('data:image/png;base64,' + _pv2_b64.b64encode(_buf.getvalue()).decode('ascii'))
    _pv2_plt.close('all')
`;
      await py.runPythonAsync(wrappedCode);
      const encodedPlots = (await py.runPythonAsync("import json as _j; _j.dumps(_pv2_plot_list)")) as string;
      const parsedPlots = JSON.parse(encodedPlots || "[]") as string[];
      setStdout(outChunks.join("\n"));
      setStderr(errChunks.join("\n"));
      setPlots(parsedPlots);
      setMobilePane("output");
    } catch (err) {
      setStdout("");
      setPlots([]);
      setStderr(err instanceof Error ? err.message : "Pyodide execution failed.");
      setMobilePane("output");
    }
  };

  const handleRun = async () => {
    setRunning(true);
    setStdout("");
    setStderr("");
    setPlots([]);
    if (mode === "pyodide") {
      await runPyodide();
    } else {
      await runServerSandbox();
    }
    setRunning(false);
  };

  return (
    <div className="glass-surface overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            Python 3 Scientific Stack
          </span>
          {languages.length > 0 && (
            <select
              value={runtimeId}
              onChange={(e) => setRuntimeId(e.target.value)}
              className="glossy-field rounded-lg px-2 py-1 text-xs"
            >
              {languages.map((l) => (
                <option key={l.id} value={l.runtime_identifier}>
                  {l.name}
                </option>
              ))}
            </select>
          )}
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
          <GlossyButton
            type="button"
            variant="secondary"
            onClick={() => {
              setCode(initialCode);
              setStdout("");
              setStderr("");
              setPlots([]);
            }}
            className="min-h-[36px] px-3 py-1 text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </GlossyButton>
          <GlossyButton
            type="button"
            variant="emerald"
            onClick={() => void handleRun()}
            disabled={running}
            className="min-h-[36px] px-4 py-1 text-xs"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? "Running..." : "Run Code"}</span>
          </GlossyButton>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 py-1.5 text-[11px] sm:px-4">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-[var(--text-muted)]">Presets:</span>
          {SCIENTIFIC_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setCode(p.code);
                setStdout("");
                setStderr("");
                setPlots([]);
              }}
              className="rounded-lg border border-[var(--border-subtle)] px-2 py-0.5 font-medium text-[var(--text-prose)] hover:border-emerald-400 hover:text-emerald-400"
            >
              {p.label}
            </button>
          ))}
        </div>
        {libraries.length > 0 && (
          <div className="hidden flex-wrap gap-1 sm:flex">
            {libraries.map((lib) => (
              <span
                key={lib.id}
                className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-400"
              >
                {lib.package_name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="flex border-b border-[var(--border-subtle)] bg-[var(--surface-subtle)] lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane("editor")}
          className={`flex-1 py-2 text-xs font-semibold ${mobilePane === "editor" ? "border-b-2 border-emerald-400 text-emerald-400" : "text-[var(--text-muted)]"}`}
        >
          Editor
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("output")}
          className={`flex-1 py-2 text-xs font-semibold ${mobilePane === "output" ? "border-b-2 border-orange-400 text-orange-400" : "text-[var(--text-muted)]"}`}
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
          className={`${mobilePane === "output" ? "hidden lg:block" : "block"} w-full resize-y bg-[var(--surface-subtle)] p-4 font-mono text-xs leading-relaxed text-[var(--text-heading)] focus:outline-none sm:text-sm`}
        />
        <div className={`${mobilePane === "editor" ? "hidden lg:block" : "block"} min-h-[260px] space-y-3 bg-[var(--bg-canvas)] p-4`}>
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
