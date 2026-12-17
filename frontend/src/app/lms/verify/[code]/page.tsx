import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Award, CheckCircle2 } from "lucide-react";
import { PrintCertificateButton } from "@/components/lms/PrintCertificateButton";
import { GlassCard, GlossyButton } from "@/components/ui/GlassPrimitives";
import { resolveLMSTitle } from "@/lib/branding";
import { safeServerGet } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  return {
    title: `Certificate Verification (${code}) | ${resolveLMSTitle()}`,
    description: `Verify official Python, Data Science, and Physics certificate credential ${code}.`,
  };
}

interface CertificateData {
  certificate_code: string;
  recipient_name: string;
  course_title: string;
  overall_percentage: string;
  issued_at: string;
  is_valid: boolean;
  academy_name?: string;
  issuer_name?: string;
  issuer_title?: string;
  signature_image?: string | null;
  seal_image?: string | null;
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
    <main className="mx-auto w-full max-w-5xl space-y-6 px-[47px] py-8 sm:px-[63px] lg:px-[79px]">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href="/lms">
          <GlossyButton variant="secondary" className="min-h-[38px] px-3 py-1.5 text-xs">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Learn with Sandwip
          </GlossyButton>
        </Link>
        {cert && <PrintCertificateButton />}
      </div>

      {!cert ? (
        <GlassCard className="space-y-4 text-center">
          <h1 className="text-xl font-bold text-rose-400">Certificate Not Found or Revoked</h1>
          <Link href="/lms">
            <GlossyButton>Browse Courses</GlossyButton>
          </Link>
        </GlassCard>
      ) : (
        <>
          <GlassCard className="space-y-6 border-2 border-emerald-500/40 p-6 sm:p-8 text-center print:border-slate-800 print:bg-white print:text-slate-900">
            <div className="flex flex-col items-center gap-2">
              <Award className="h-14 w-14 text-indigo-400" />
              <p className="text-sm font-bold uppercase tracking-widest text-orange-400">
                {resolveLMSTitle(cert.academy_name)}
              </p>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> Verified Official Credential ({cert.certificate_code})
            </div>

            <div>
              <p className="text-xs uppercase tracking-widest text-[var(--text-muted)]">Awarded To</p>
              <h1 className="mt-1 text-3xl font-extrabold text-[var(--text-heading)] print:text-slate-900">
                {cert.recipient_name}
              </h1>
              <p className="mt-2 text-sm text-[var(--text-muted)]">
                For completing 100% of curriculum topics, exercises, and passing all required assessments in
              </p>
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

            <div className="grid grid-cols-2 items-end gap-4 border-t border-[var(--border-subtle)] pt-5 text-xs">
              <div className="text-left">
                {cert.signature_image && (
                  <img src={cert.signature_image} alt="Issuer Signature" className="mb-1 h-10 object-contain" />
                )}
                <p className="font-bold text-[var(--text-heading)]">{cert.issuer_name || "Lead Instructor"}</p>
                <p className="text-[var(--text-muted)]">{cert.issuer_title || "Founder"}</p>
              </div>
              <div className="flex flex-col items-end">
                {cert.seal_image && (
                  <img src={cert.seal_image} alt="Official Seal" className="mb-1 h-12 w-12 object-contain" />
                )}
                <p className="text-[var(--text-muted)]">
                  Issued: {new Date(cert.issued_at).toLocaleDateString()}
                </p>
              </div>
            </div>
          </GlassCard>
        </>
      )}
    </main>
  );
}
