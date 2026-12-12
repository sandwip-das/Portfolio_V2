import { Award, CheckCircle2 } from "lucide-react";
import { GlassCard } from "@/components/ui/GlassPrimitives";
import { safeServerGet } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

interface CertificateData {
  certificate_code: string;
  recipient_name: string;
  course_title: string;
  overall_percentage: string;
  issued_at: string;
  is_valid: boolean;
  module_scores: Array<{ module_title: string; percentage_score: string }>;
}

export default async function CertificateVerifyPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const cert = await safeServerGet<CertificateData>(`/api/v1/lms/verify/${encodeURIComponent(code)}/`);

  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      {!cert ? (
        <GlassCard className="text-center">
          <h1 className="text-xl font-bold text-rose-400">Certificate Not Found or Revoked</h1>
        </GlassCard>
      ) : (
        <GlassCard className="space-y-6 border-2 border-emerald-500/40 p-8 text-center">
          <Award className="mx-auto h-14 w-14 text-amber-400" />
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-400">
            <CheckCircle2 className="h-4 w-4" /> Verified Official Credential ({cert.certificate_code})
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-[var(--text-muted)]">Awarded To</p>
            <h1 className="mt-1 text-3xl font-extrabold text-[var(--text-heading)]">{cert.recipient_name}</h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">For completing 100% of curriculum and passing all required exams in</p>
            <h2 className="mt-1 text-xl font-bold text-orange-400">{cert.course_title}</h2>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-left">
            <div className="mb-3 flex justify-between border-b border-[var(--border-subtle)] pb-2 text-sm font-bold">
              <span>Overall Verified Score</span>
              <span className="text-emerald-400">{cert.overall_percentage}%</span>
            </div>
            <div className="space-y-1.5 text-xs">
              {cert.module_scores.map((m, idx) => (
                <div key={idx} className="flex justify-between text-[var(--text-muted)]">
                  <span>{m.module_title}</span>
                  <span className="font-semibold text-[var(--text-heading)]">{m.percentage_score}%</span>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            Issued: {new Date(cert.issued_at).toLocaleDateString()}
          </p>
        </GlassCard>
      )}
    </main>
  );
}
