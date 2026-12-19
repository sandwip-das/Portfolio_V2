"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, ClipboardCheck, Play } from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { ensureCsrfToken } from "@/lib/clientApi";

interface PendingAnswer {
  question_id: number;
  question_text: string;
  question_format: string;
  code_snippet?: string;
  test_assertions_code?: string;
  max_marks: string;
  rubric: string;
  sample_answer: string;
  submitted_code: string;
  execution_output: string;
  written_response: string;
  marks_awarded: string;
  reviewer_feedback: string;
  is_correct?: boolean | null;
}

interface PendingAttempt {
  attempt_id: number;
  learner_email: string;
  course_title: string;
  assessment_title: string;
  assessment_type: string;
  attempt_number: number;
  max_attempts: number;
  total_marks: string;
  score_obtained?: string;
  score_percentage?: string;
  pass_percentage: string;
  passed?: boolean;
  grading_status: string;
  attempted_at?: string;
  answers: PendingAnswer[];
}

export function AdminGradingQueue({
  apiBase,
  onGraded,
}: {
  apiBase: string;
  onGraded: (message: string) => void;
}) {
  const [statusFilter, setStatusFilter] = useState<"pending_review" | "graded" | "all">("pending_review");
  const [attempts, setAttempts] = useState<PendingAttempt[]>([]);
  const [marksMap, setMarksMap] = useState<Record<string, string>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [liveRuns, setLiveRuns] = useState<
    Record<string, { ok: boolean; stdout: string; stderr: string; plots: string[] }>
  >({});
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAttempts = async (targetStatus = statusFilter) => {
    setLoading(true);
    const res = await fetch(`${apiBase}/lms/attempts/?status=${targetStatus}`, { credentials: "include" });
    if (res.ok) {
      const data = (await res.json()) as { results: PendingAttempt[] };
      setAttempts(data.results || []);
    } else {
      onGraded(`Unable to load grading queue (HTTP ${res.status}).`);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadAttempts(statusFilter);
  }, [apiBase, statusFilter]);

  const handleRunLiveCode = async (key: string, code: string, assertions = "") => {
    setRunningKey(key);
    const csrf = await ensureCsrfToken();
    const res = await fetch(`${apiBase}/lms/run-code/`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(csrf ? { "X-CSRFToken": csrf } : {}),
      },
      body: JSON.stringify({ code, test_assertions_code: assertions }),
    });
    setRunningKey(null);
    if (res.ok) {
      const data = (await res.json()) as { ok: boolean; stdout: string; stderr: string; plots: string[] };
      setLiveRuns((prev) => ({ ...prev, [key]: data }));
    } else {
      const errData = (await res.json().catch(() => ({}))) as { detail?: string; stderr?: string };
      setLiveRuns((prev) => ({
        ...prev,
        [key]: { ok: false, stdout: "", stderr: errData.detail || errData.stderr || `Sandbox error (HTTP ${res.status}).`, plots: [] },
      }));
    }
  };

  const handleGradeSubmit = async (attempt: PendingAttempt) => {
    setSubmittingId(attempt.attempt_id);
    const csrf = await ensureCsrfToken();
    const grades = attempt.answers.map((ans) => {
      const key = `${attempt.attempt_id}_${ans.question_id}`;
      return {
        question_id: ans.question_id,
        marks_awarded: marksMap[key] ?? ans.marks_awarded ?? "0.00",
        reviewer_feedback: feedbackMap[key] ?? ans.reviewer_feedback ?? "",
      };
    });

    const res = await fetch(`${apiBase}/lms/attempts/${attempt.attempt_id}/grade/`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(csrf ? { "X-CSRFToken": csrf } : {}),
      },
      body: JSON.stringify({ grades }),
    });
    setSubmittingId(null);
    if (res.ok) {
      const data = (await res.json()) as {
        score_percentage: string;
        passed: boolean;
        certificate_code?: string | null;
      };
      onGraded(
        `Graded (${data.score_percentage}% - ${data.passed ? "PASSED" : "FAILED"})${
          data.certificate_code ? ` • Certificate Issued: ${data.certificate_code}` : ""
        }`
      );
      await loadAttempts(statusFilter);
    } else {
      onGraded("Unable to save grade. Please verify mark values.");
    }
  };

  return (
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--text-heading)]">
          <ClipboardCheck className="h-5 w-5 text-[var(--accent-emerald)]" />
          <span>Manual Exam Grading Console (Paper Checking)</span>
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {(["pending_review", "graded", "all"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-xl border px-3 py-1.5 font-semibold capitalize transition ${
                statusFilter === tab
                  ? "crm-active-lms shadow-sm"
                  : "border-[var(--border-subtle)] text-[var(--text-prose)] hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/12"
              }`}
            >
              {tab.replace("_", " ")}
            </button>
          ))}
          <GlossyButton variant="secondary" onClick={() => void loadAttempts(statusFilter)} className="px-3 py-1.5 text-xs">
            Refresh
          </GlossyButton>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-[var(--text-muted)]">Loading exam attempts...</p>
      ) : attempts.length === 0 ? (
        <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4 text-xs text-[var(--accent-emerald)]">
          No exam papers match the &ldquo;{statusFilter.replace("_", " ")}&rdquo; queue.
        </p>
      ) : (
        <div className="space-y-4">
          {attempts.map((att) => {
            const previewTotal = att.answers.reduce((acc, ans) => {
              const key = `${att.attempt_id}_${ans.question_id}`;
              const val = Number(marksMap[key] ?? ans.marks_awarded ?? 0);
              return acc + (Number.isFinite(val) ? val : 0);
            }, 0);
            return (
              <div key={att.attempt_id} className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2 text-xs">
                  <div>
                    <span className="font-bold text-[var(--accent-orange)]">{att.course_title}</span> —{" "}
                    <span className="font-semibold text-[var(--text-heading)]">{att.assessment_title}</span>
                    <span className="ml-2 rounded bg-[var(--surface-card)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
                      {att.grading_status.replace("_", " ")}
                    </span>
                  </div>
                  <span className="text-[var(--text-prose)]">
                    Learner: <strong>{att.learner_email}</strong> • Attempt {att.attempt_number}/{att.max_attempts} •
                    Pass {att.pass_percentage}% • Preview Total:{" "}
                    <strong className="text-[var(--accent-emerald)]">
                      {previewTotal.toFixed(2)} / {att.total_marks}
                    </strong>
                  </span>
                </div>

                {att.answers.map((ans) => {
                  const key = `${att.attempt_id}_${ans.question_id}`;
                  const runData = liveRuns[key];
                  return (
                    <div key={key} className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[var(--text-heading)]">
                        <span>{ans.question_text}</span>
                        <div className="flex items-center gap-2">
                          {ans.is_correct === true && (
                            <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-emerald)]">
                              Auto-Test Passed
                            </span>
                          )}
                          {ans.is_correct === false && (
                            <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-rose)]">
                              Auto-Test Failed
                            </span>
                          )}
                          <span className="text-[var(--accent-indigo)]">Max: {ans.max_marks}</span>
                        </div>
                      </div>

                      {ans.rubric && <p className="text-[var(--text-muted)]">Rubric: {ans.rubric}</p>}
                      {ans.sample_answer && (
                        <p className="rounded bg-[var(--surface-subtle)] p-2 text-[var(--text-prose)]">
                          <strong className="text-[var(--accent-orange)]">Reference Answer:</strong> {ans.sample_answer}
                        </p>
                      )}

                      {ans.submitted_code && (
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-prose)]">Submitted Python Code:</span>
                            <GlossyButton
                              type="button"
                              variant="secondary"
                              disabled={runningKey === key}
                              onClick={() =>
                                void handleRunLiveCode(key, ans.submitted_code, ans.test_assertions_code || "")
                              }
                              className="min-h-[32px] px-2.5 py-1 text-[11px]"
                            >
                              <Play className="h-3 w-3 text-[var(--accent-emerald)]" />{" "}
                              {runningKey === key ? "Running..." : "Run Code & Assertions"}
                            </GlossyButton>
                          </div>
                          <pre className="overflow-x-auto rounded-lg bg-[#0d1117] p-2.5 font-mono text-emerald-300">
                            {ans.submitted_code}
                          </pre>
                          {ans.test_assertions_code && (
                            <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[#0d1117] p-2 font-mono text-[11px] text-indigo-300">
                              Assertions: {ans.test_assertions_code}
                            </pre>
                          )}
                        </div>
                      )}

                      {runData && (
                        <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[#0d1117] p-2.5">
                          <p className={`font-bold ${runData.ok ? "text-emerald-400" : "text-rose-400"}`}>
                            Live Sandbox Result: {runData.ok ? "PASSED" : "FAILED"}
                          </p>
                          {runData.stdout && (
                            <pre className="whitespace-pre-wrap font-mono text-emerald-300">{runData.stdout}</pre>
                          )}
                          {runData.stderr && (
                            <pre className="whitespace-pre-wrap font-mono text-rose-300">{runData.stderr}</pre>
                          )}
                          {runData.plots.map((src, i) => (
                            <img key={i} src={src} alt={`Plot ${i + 1}`} className="max-h-60 rounded border bg-white p-1" />
                          ))}
                        </div>
                      )}

                      {ans.execution_output && (
                        <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-[#0d1117] p-2 font-mono text-slate-200">
                          Recorded Output: {ans.execution_output}
                        </pre>
                      )}
                      {ans.written_response && (
                        <p className="whitespace-pre-wrap rounded-lg bg-[var(--surface-subtle)] p-2.5 text-[var(--text-prose)]">
                          {ans.written_response}
                        </p>
                      )}

                      <div className="grid gap-2.5 pt-1 sm:grid-cols-3">
                        <div className="space-y-1.5">
                          <GlossyInput
                            label={`Marks (0 - ${ans.max_marks})`}
                            placeholder="0.00"
                            value={marksMap[key] ?? ans.marks_awarded}
                            onChange={(e) => setMarksMap({ ...marksMap, [key]: e.target.value })}
                          />
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => setMarksMap({ ...marksMap, [key]: ans.max_marks })}
                              className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-emerald)] hover:bg-emerald-500/30"
                            >
                              Full Marks ({ans.max_marks})
                            </button>
                            <button
                              type="button"
                              onClick={() => setMarksMap({ ...marksMap, [key]: "0.00" })}
                              className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-rose)] hover:bg-rose-500/30"
                            >
                              0
                            </button>
                          </div>
                        </div>
                        <div className="sm:col-span-2">
                          <GlossyInput
                            label="Reviewer Feedback"
                            placeholder="Enter concise grading feedback..."
                            value={feedbackMap[key] ?? ans.reviewer_feedback}
                            onChange={(e) => setFeedbackMap({ ...feedbackMap, [key]: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}

                <GlossyButton
                  variant="emerald"
                  disabled={submittingId === att.attempt_id}
                  onClick={() => void handleGradeSubmit(att)}
                >
                  <CheckCircle2 className="h-4 w-4" />{" "}
                  {submittingId === att.attempt_id ? "Saving..." : "Submit Final Marks & Evaluate Certificate"}
                </GlossyButton>
              </div>
            );
          })}
        </div>
      )}
    </GlassCard>
  );
}
