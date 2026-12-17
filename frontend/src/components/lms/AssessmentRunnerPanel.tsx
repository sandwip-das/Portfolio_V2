"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Award, CheckCircle2, Clock, Lock, Play, RotateCcw, XCircle } from "lucide-react";
import { GlassCard, GlossyButton, GlossyTextarea } from "@/components/ui/GlassPrimitives";
import { CodeSnippetCard } from "@/components/ui/RichMediaRenderer";
import { apiRequest } from "@/lib/clientApi";

interface SafeOption {
  id: number;
  option_text: string;
  display_order: number;
}

interface SafeQuestion {
  id: number;
  question_format: "mcq" | "python_coding" | "written";
  pool_tier: number;
  question_text: string;
  code_snippet: string;
  starter_code: string;
  marks: string;
  options: SafeOption[];
}

interface LoadedAssessment {
  id: number;
  title: string;
  assessment_type: string;
  total_marks: string;
  pass_percentage: string;
  attempt_number: number;
  max_attempts: number;
  requires_manual_review: boolean;
  time_limit_minutes: number;
  started_at?: string;
  expires_at?: string | null;
  questions: SafeQuestion[];
}

interface SubmittedResult {
  attempt_id: number;
  attempt_number: number;
  grading_status: "auto_graded" | "pending_review" | "graded";
  score_obtained: string;
  total_marks: string;
  score_percentage: string;
  passed: boolean;
  certificate_code?: string | null;
  feedback: Array<{
    question_id: number;
    is_correct: boolean;
    selected_option_id: number | null;
    options_feedback: Array<{
      option_id: number;
      option_text: string;
      is_correct: boolean;
      explanation: string;
    }>;
  }>;
}

export function AssessmentRunnerPanel({
  assessmentId,
  onAddToCart,
  onSubmitted,
}: {
  assessmentId: number;
  onAddToCart: () => void;
  onSubmitted?: () => void;
}) {
  const [loaded, setLoaded] = useState<LoadedAssessment | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [isLocked, setIsLocked] = useState(false);

  const [selectedMcq, setSelectedMcq] = useState<Record<number, number>>({});
  const [codeInputs, setCodeInputs] = useState<Record<number, string>>({});
  const [codeOutputs, setCodeOutputs] = useState<Record<number, { ok: boolean; text: string }>>({});
  const [runningQuestionId, setRunningQuestionId] = useState<number | null>(null);
  const [writtenInputs, setWrittenInputs] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SubmittedResult | null>(null);
  const [remainingSecs, setRemainingSecs] = useState<number | null>(null);

  const fetchAttempt = async () => {
    setErrorMsg("");
    setIsLocked(false);
    setResult(null);
    setSelectedMcq({});
    setCodeOutputs({});
    setWrittenInputs({});
    const res = await apiRequest<LoadedAssessment & { detail?: string }>(
      `/api/v1/lms/assessments/${assessmentId}/`
    );
    if (res.ok) {
      setLoaded(res.data);
      const initialCode: Record<number, string> = {};
      for (const q of res.data.questions) {
        if (q.question_format === "python_coding") {
          initialCode[q.id] = q.starter_code || "# Write your Python solution\n";
        }
      }
      setCodeInputs(initialCode);
    } else if (res.status === 403) {
      setLoaded(null);
      setIsLocked(true);
      setErrorMsg(res.data.detail || "Paid course access required for this exam.");
    } else {
      setLoaded(null);
      setErrorMsg(res.data.detail || "Unable to load assessment.");
    }
  };

  useEffect(() => {
    void fetchAttempt();
  }, [assessmentId]);

  useEffect(() => {
    if (!loaded?.expires_at || result) {
      setRemainingSecs(null);
      return;
    }
    const targetMs = new Date(loaded.expires_at).getTime();
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setRemainingSecs(diff);
    };
    updateTimer();
    const timer = setInterval(updateTimer, 1000);
    return () => clearInterval(timer);
  }, [loaded?.expires_at, result]);

  const runCodingTest = async (questionId: number) => {
    setRunningQuestionId(questionId);
    const code = codeInputs[questionId] || "";
    const res = await apiRequest<{ ok: boolean; stdout?: string; stderr?: string; detail?: string }>(
      "/api/v1/lms/playground/execute/",
      { method: "POST", body: JSON.stringify({ code }) }
    );
    setRunningQuestionId(null);
    if (!res.ok) {
      setCodeOutputs((prev) => ({
        ...prev,
        [questionId]: { ok: false, text: res.data.detail || res.data.stderr || `Execution error (${res.status}).` },
      }));
      return;
    }
    const combined = [res.data.stdout, res.data.stderr].filter(Boolean).join("\n");
    setCodeOutputs((prev) => ({
      ...prev,
      [questionId]: { ok: !res.data.stderr, text: combined || "Executed with no output." },
    }));
  };

  const submitAssessment = async () => {
    if (!loaded || submitting) return;
    setErrorMsg("");
    setSubmitting(true);
    const answers = loaded.questions.map((q) => {
      if (q.question_format === "mcq") {
        return { question_id: q.id, selected_option_id: selectedMcq[q.id] ?? null };
      }
      if (q.question_format === "python_coding") {
        return {
          question_id: q.id,
          submitted_code: codeInputs[q.id] || "",
          execution_output: codeOutputs[q.id]?.text || "",
        };
      }
      return { question_id: q.id, written_response: writtenInputs[q.id] || "" };
    });

    const res = await apiRequest<SubmittedResult & { detail?: string }>(
      `/api/v1/lms/assessments/${assessmentId}/submit/`,
      { method: "POST", body: JSON.stringify({ answers }) }
    );
    setSubmitting(false);
    if (res.ok) {
      setResult(res.data);
      onSubmitted?.();
    } else {
      setErrorMsg(res.data.detail || "Failed to submit assessment.");
    }
  };

  useEffect(() => {
    if (remainingSecs === 0 && loaded?.expires_at && !result && !submitting) {
      void submitAssessment();
    }
  }, [remainingSecs]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitAssessment();
  };

  if (isLocked) {
    return (
      <GlassCard className="space-y-4 border-indigo-500/40 text-center">
        <Lock className="mx-auto h-10 w-10 text-indigo-400" />
        <h2 className="text-xl font-bold text-[var(--text-heading)]">Paid Exam Locked</h2>
        <p className="text-sm text-[var(--text-muted)]">{errorMsg}</p>
        <GlossyButton onClick={onAddToCart}>Add Course to Cart & Unlock</GlossyButton>
      </GlassCard>
    );
  }

  if (errorMsg && !loaded) {
    return (
      <GlassCard className="space-y-3 text-center">
        <p className="text-sm font-semibold text-[var(--accent-indigo)]">{errorMsg}</p>
      </GlassCard>
    );
  }

  if (!loaded) {
    return <GlassCard className="text-sm text-[var(--text-muted)]">Loading assessment...</GlassCard>;
  }

  return (
    <GlassCard className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-bold uppercase text-[var(--accent-orange)]">
            {loaded.assessment_type.replace("_", " ")} • Attempt {loaded.attempt_number} of {loaded.max_attempts}
          </span>
          <h1 className="mt-1.5 text-xl font-extrabold text-[var(--text-heading)] sm:text-2xl">{loaded.title}</h1>
        </div>
        <div className="flex flex-wrap gap-3 text-xs text-[var(--text-muted)]">
          <span>Marks: {loaded.total_marks}</span>
          <span>Pass: {loaded.pass_percentage}%</span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" /> {loaded.time_limit_minutes}m
          </span>
          {remainingSecs !== null && (
            <span
              className={`rounded-lg px-2 py-0.5 font-mono font-bold ${
                remainingSecs <= 120 ? "bg-rose-500/20 text-[var(--accent-rose)]" : "bg-emerald-500/15 text-[var(--accent-emerald)]"
              }`}
            >
              {String(Math.floor(remainingSecs / 60)).padStart(2, "0")}:
              {String(remainingSecs % 60).padStart(2, "0")} left
            </span>
          )}
        </div>
      </div>

      {errorMsg && (
        <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs font-semibold text-[var(--accent-rose)]">
          {errorMsg}
        </p>
      )}

      {result ? (
        <div className="space-y-5">
          <div
            className={`rounded-2xl border p-5 ${
              result.grading_status === "pending_review"
                ? "border-indigo-500/40 bg-indigo-500/10"
                : result.passed
                ? "border-emerald-500/40 bg-emerald-500/10"
                : "border-rose-500/40 bg-rose-500/10"
            }`}
          >
            {result.grading_status === "pending_review" ? (
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-[var(--accent-indigo)]">
                  Submitted — Pending Instructor Manual Review
                </h2>
                <p className="text-xs text-[var(--text-prose)]">
                  Attempt #{result.attempt_number} recorded. Once reviewed in the instructor grading console, your final percentage and certificate eligibility update automatically.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {result.passed ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                  ) : (
                    <XCircle className="h-6 w-6 text-rose-400" />
                  )}
                  <div>
                    <h2 className="text-lg font-bold text-[var(--text-heading)]">
                      {result.passed ? "Passed!" : "Not Passed Yet"} ({result.score_percentage}%)
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Score: {result.score_obtained} / {result.total_marks}
                    </p>
                  </div>
                </div>
                {result.certificate_code && (
                  <Link href={`/lms/verify/${result.certificate_code}`}>
                    <GlossyButton variant="emerald">
                      <Award className="h-4 w-4" /> View Verified Certificate
                    </GlossyButton>
                  </Link>
                )}
              </div>
            )}
          </div>

          {result.feedback.map((fb, idx) => (
            <div key={fb.question_id} className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-4">
              <p className="text-sm font-bold text-[var(--text-heading)]">
                Question #{idx + 1} — {fb.is_correct ? "Correct" : "Incorrect"}
              </p>
              <div className="space-y-2">
                {fb.options_feedback.map((opt) => (
                  <div
                    key={opt.option_id}
                    className={`rounded-lg border p-2.5 text-xs ${
                      opt.is_correct
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : opt.option_id === fb.selected_option_id
                        ? "border-rose-500/40 bg-rose-500/10"
                        : "border-[var(--border-subtle)] opacity-80"
                    }`}
                  >
                    <p className="font-semibold text-[var(--text-heading)]">
                      {opt.option_text} {opt.is_correct ? "(Correct)" : opt.option_id === fb.selected_option_id ? "(Your choice)" : ""}
                    </p>
                    {opt.explanation && <p className="mt-1 text-[var(--text-muted)]">{opt.explanation}</p>}
                  </div>
                ))}
              </div>
            </div>
          ))}

          {loaded.attempt_number < loaded.max_attempts && (
            <GlossyButton variant="secondary" onClick={() => void fetchAttempt()}>
              <RotateCcw className="h-4 w-4" /> Take Next Unique Retake (Attempt {loaded.attempt_number + 1}/{loaded.max_attempts})
            </GlossyButton>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {loaded.questions.map((q, idx) => (
            <div key={q.id} className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-[var(--text-heading)]">
                  {idx + 1}. {q.question_text}
                </p>
                <span className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-heading)]">
                  {q.marks} pts
                </span>
              </div>

              {q.code_snippet && <CodeSnippetCard title="Reference Code" code={q.code_snippet} />}

              {q.question_format === "mcq" && (
                <div className="space-y-2">
                  {q.options.map((opt) => (
                    <label
                      key={opt.id}
                      className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm transition ${
                        selectedMcq[q.id] === opt.id
                          ? "border-orange-500 bg-orange-500/10"
                          : "border-[var(--border-subtle)] hover:border-orange-400/60"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`q_${q.id}`}
                        checked={selectedMcq[q.id] === opt.id}
                        onChange={() => setSelectedMcq({ ...selectedMcq, [q.id]: opt.id })}
                      />
                      <span>{opt.option_text}</span>
                    </label>
                  ))}
                </div>
              )}

              {q.question_format === "python_coding" && (
                <div className="space-y-2">
                  <textarea
                    rows={7}
                    spellCheck={false}
                    value={codeInputs[q.id] || ""}
                    onChange={(e) => setCodeInputs({ ...codeInputs, [q.id]: e.target.value })}
                    className="glossy-field w-full rounded-xl p-3 font-mono text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <GlossyButton
                      type="button"
                      variant="emerald"
                      disabled={runningQuestionId === q.id}
                      onClick={() => void runCodingTest(q.id)}
                      className="px-3 py-1.5 text-xs"
                    >
                      <Play className="h-3.5 w-3.5" />{" "}
                      {runningQuestionId === q.id ? "Running..." : "Test Python Output"}
                    </GlossyButton>
                  </div>
                  {codeOutputs[q.id] && (
                    <pre
                      className={`overflow-x-auto whitespace-pre-wrap rounded-xl bg-[#0d1117] p-3 font-mono text-xs ${
                        codeOutputs[q.id].ok ? "text-emerald-300" : "text-rose-300"
                      }`}
                    >
                      {codeOutputs[q.id].text}
                    </pre>
                  )}
                </div>
              )}

              {q.question_format === "written" && (
                <GlossyTextarea
                  rows={5}
                  placeholder="Write your full analytical explanation or derivation..."
                  value={writtenInputs[q.id] || ""}
                  onChange={(e) => setWrittenInputs({ ...writtenInputs, [q.id]: e.target.value })}
                />
              )}
            </div>
          ))}

          <GlossyButton type="submit" disabled={submitting} className="w-full">
            {submitting ? "Submitting..." : "Submit Assessment"}
          </GlossyButton>
        </form>
      )}
    </GlassCard>
  );
}
