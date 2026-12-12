interface BackendHealth {
  status: string;
  service: string;
  database?: {
    connected: boolean;
    engine: string;
  };
}

async function fetchBackendHealth(): Promise<BackendHealth | null> {
  const baseUrl =
    process.env.INTERNAL_API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    "http://localhost:8000";

  try {
    const res = await fetch(`${baseUrl}/api/v1/health/`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as BackendHealth;
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const backendHealth = await fetchBackendHealth();

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-6 py-16">
      <section className="w-full rounded-2xl border border-white/15 bg-slate-900/70 p-8 shadow-2xl backdrop-blur-xl">
        <span className="inline-block rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-xs font-semibold text-orange-300">
          Step 1 Base Setup
        </span>
        <h1 className="mt-4 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Portfolio V2 Frontend Container Ready
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
          Next.js App Router, strict TypeScript, and Tailwind CSS standalone
          build configured for independent hosting.
        </p>

        <div className="mt-6 rounded-xl border border-white/10 bg-slate-950/70 p-4 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Backend API Connection</span>
            {backendHealth?.status === "ok" ? (
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                Connected ({backendHealth.database?.engine ?? "db"})
              </span>
            ) : (
              <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-medium text-amber-300">
                Standby (Start backend server to connect)
              </span>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
