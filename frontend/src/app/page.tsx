import { fetchBackendHealth, fetchCoreBootstrap } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [backendHealth, bootstrap] = await Promise.all([
    fetchBackendHealth(),
    fetchCoreBootstrap(),
  ]);

  const settings = bootstrap?.site_settings;
  const menus = bootstrap?.navbar_menus ?? [];

  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/15 bg-slate-900/70 px-6 py-4 backdrop-blur-xl">
        <span className="text-lg font-semibold tracking-tight text-orange-400">
          {settings?.nav_name || "Portfolio"}
        </span>
        <nav className="flex flex-wrap items-center gap-4 text-sm text-slate-300">
          {menus.map((item) => (
            <a
              key={item.id}
              href={
                item.target_type === "section"
                  ? `#${item.target_identifier}`
                  : item.target_identifier
              }
              target={item.open_in_new_tab ? "_blank" : undefined}
              rel={item.open_in_new_tab ? "noopener noreferrer" : undefined}
              className="transition hover:text-orange-400"
            >
              {item.name}
            </a>
          ))}
        </nav>
      </header>

      <section className="my-12 rounded-2xl border border-white/15 bg-slate-900/70 p-8 shadow-2xl backdrop-blur-xl">
        <p className="text-sm font-medium text-orange-400">
          {settings?.hero_greeting || "Welcome"}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-5xl">
          {settings?.hero_name || "Portfolio V2"}
        </h1>
        <p className="mt-2 text-base font-medium text-pink-300 sm:text-lg">
          {settings?.hero_tagline || "Dynamic Backend-Driven Platform"}
        </p>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
          {settings?.hero_description ||
            "Connect the Django backend server to render dynamic portfolio settings, blog previews, and Python LMS modules."}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="#contact"
            className="rounded-xl bg-gradient-to-r from-orange-500 to-pink-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-orange-500/20"
          >
            {settings?.hero_primary_cta_text || "Hire Me"}
          </a>
          <a
            href={settings?.blog_app_url || "/blog"}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-semibold text-slate-100"
          >
            {settings?.blog_preview_cta_text || "Explore Full Blog"}
          </a>
          <a
            href={settings?.lms_app_url || "/lms"}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-5 py-2.5 text-sm font-semibold text-emerald-300"
          >
            {settings?.lms_preview_cta_text || "Open Learning Portal"}
          </a>
        </div>

        <div className="mt-8 rounded-xl border border-white/10 bg-slate-950/70 p-4 text-sm">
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

      <footer className="text-center text-xs text-slate-500">
        {settings?.footer_copyright || "Portfolio V2"}
      </footer>
    </main>
  );
}
