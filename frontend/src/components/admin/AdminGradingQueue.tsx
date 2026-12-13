"use client";

import React, { useEffect, useState } from "react";
import { Award, CheckCircle2, ClipboardCheck } from "lucide-react";
import { GlassCard, GlossyButton, GlossyInput } from "@/components/ui/GlassPrimitives";
import { ensureCsrfToken } from "@/lib/clientApi";

interface PendingAnswer {
  question_id: number;
  question_text: string;
  question_format: string;
  max_marks: string;
  rubric: string;
  sample_answer: string;
  submitted_code: string;
  execution_output: string;
  written_response: string;
  marks_awarded: string;
  reviewer_feedback: string;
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
  pass_percentage: string;
  grading_status: string;
  answers: PendingAnswer[];
}

export function AdminGradingQueue({
  apiBase,
  onGraded,
}: {
  apiBase: string;
  onGraded: (message: string) => void;
}) {
  const [attempts, setAttempts] = useState<PendingAttempt[]>([]);
  const [marksMap, setMarksMap] = useState<Record<string, string>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const loadAttempts = async () => {
    setLoading(true);
    const res = await fetch(`${apiBase}/lms/attempts/?status=pending_review`, { credentials: "include" });
    if (res.ok) {
      const data = (await res.json()) as { results: PendingAttempt[] };
      setAttempts(data.results || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    void loadAttempts();
  }, [apiBase]);

  const handleGradeSubmit = async (attempt: PendingAttempt) => {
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
      await loadAttempts();
    }
  };

  return (
    <GlassCard className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white">
          <ClipboardCheck className="h-5 w-5 text-emerald-400" />
          <span>Manual Exam Grading Console</span>
        </h2>
        <GlossyButton variant="secondary" onClick={() => void loadAttempts()} className="px-3 py-1.5 text-xs">
          Refresh Queue
        </GlossyButton>
      </div>

      {loading ? (
        <p className="text-xs text-slate-400">Loading pending review attempts...</p>
      ) : attempts.length === 0 ? (
        <p className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-xs text-emerald-300">
          All coding, written, and final exams are graded! Zero submissions pending review.
        </p>
      ) : (
        <div className="space-y-5">
          {attempts.map((att) => (
            <div key={att.attempt_id} className="space-y-4 rounded-2xl border border-white/15 bg-slate-900/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2 text-xs">
                <div>
                  <span className="font-bold text-orange-300">{att.course_title}</span> —{" "}
                  <span className="font-semibold text-white">{att.assessment_title}</span>
                </div>
                <span className="text-slate-300">
                  Learner: <strong>{att.learner_email}</strong> • Attempt {att.attempt_number}/{att.max_attempts} • Pass {att.pass_percentage}%
                </span>
              </div>

              {att.answers.map((ans) => {
                const key = `${att.attempt_id}_${ans.question_id}`;
                return (
                  <div key={key} className="space-y-2 rounded-xl border border-white/10 bg-slate-950/70 p-3 text-xs">
                    <div className="flex justify-between font-semibold text-white">
                      <span>{ans.question_text}</span>
                      <span className="text-amber-300">Max: {ans.max_marks}</span>
                    </div>
                    {ans.rubric && <p className="text-slate-400">Rubric: {ans.rubric}</p>}
                    {ans.submitted_code && (
                      <pre className="overflow-x-auto rounded-lg bg-black/60 p-2 font-mono text-emerald-300">
                        {ans.submitted_code}
                      </pre>
                    )}
                    {ans.execution_output && (
                      <pre className="overflow-x-auto rounded-lg bg-slate-900 p-2 font-mono text-slate-300">
                        Output: {ans.execution_output}
                      </pre>
                    )}
                    {ans.written_response && (
                      <p className="rounded-lg bg-slate-900 p-2 text-slate-200">{ans.written_response}</p>
                    )}
                    <div className="grid gap-3 pt-1 sm:grid-cols-3">
                      <GlossyInput
                        label={`Marks (0 - ${ans.max_marks})`}
                        value={marksMap[key] ?? ans.marks_awarded}
                        onChange={(e) => setMarksMap({ ...marksMap, [key]: e.target.value })}
                      />
                      <div className="sm:col-span-2">
                        <GlossyInput
                          label="Reviewer Feedback"
                          value={feedbackMap[key] ?? ans.reviewer_feedback}
                          onChange={(e) => setFeedbackMap({ ...feedbackMap, [key]: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}

              <GlossyButton variant="emerald" onClick={() => void handleGradeSubmit(att)}>
                <CheckCircle2 className="h-4 w-4" /> Submit Final Marks & Evaluate Certificate
              </GlossyButton>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}
