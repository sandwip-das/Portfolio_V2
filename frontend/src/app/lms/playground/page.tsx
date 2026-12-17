import { LMSHeader } from "@/components/lms/LMSHeader";
import { PythonPlayground } from "@/components/lms/PythonPlayground";
import { fetchLMSBootstrap } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export default async function LMSPlaygroundPage() {
  const bootstrap = await fetchLMSBootstrap();

  return (
    <div className="min-h-screen">
      <LMSHeader siteSettings={bootstrap?.site_settings ?? null} courses={bootstrap?.featured_courses ?? []} />
      <main className="w-full space-y-2.5 px-2 py-2.5 sm:px-3">
        <h1 className="text-2xl font-bold text-[var(--text-heading)]">
          Interactive Python Scientific & Physics Playground
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          Supports Python 3, NumPy, Pandas, Matplotlib, Seaborn, SciPy, and Scikit-learn with inline console and chart output.
        </p>
        <PythonPlayground />
      </main>
    </div>
  );
}
