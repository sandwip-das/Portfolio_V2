interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  loadPackage?: (names: string | string[]) => Promise<void>;
  loadPackagesFromImports?: (code: string) => Promise<void>;
  setStdout: (opts: { batched: (msg: string) => void }) => void;
  setStderr?: (opts: { batched: (msg: string) => void }) => void;
}

declare global {
  interface Window {
    loadPyodide?: (opts?: { indexURL?: string }) => Promise<PyodideInstance>;
    __pv2PyodideInstance?: PyodideInstance;
  }
}

export {};
