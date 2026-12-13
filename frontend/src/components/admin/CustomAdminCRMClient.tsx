"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  Check,
  ClipboardCheck,
  Download,
  ExternalLink,
  Eye,
  History,
  KeyRound,
  Layers,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { AdminGradingQueue } from "@/components/admin/AdminGradingQueue";
import {
  GlassCard,
  GlossyButton,
  GlossyInput,
  GlossySelect,
  GlossyTextarea,
} from "@/components/ui/GlassPrimitives";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";
import { RichMediaRenderer } from "@/components/ui/RichMediaRenderer";
import { ensureCsrfToken } from "@/lib/clientApi";

interface FieldDescriptor {
  name: string;
  label: string;
  type: string;
  required: boolean;
  read_only: boolean;
  help_text?: string;
  related_target?: string;
  choices?: Array<{ value: string; label: string }> | null;
}

interface InlineSchemaMeta {
  model_name: string;
  verbose_name_plural: string;
  fk_name: string;
  fields: FieldDescriptor[];
}

interface ModelSchemaMeta {
  app_label: string;
  model_name: string;
  object_name: string;
  verbose_name: string;
  verbose_name_plural: string;
  count: number;
  is_singleton: boolean;
  list_display: string[];
  list_editable: string[];
  fields: FieldDescriptor[];
  date_hierarchy?: string | null;
  inlines: InlineSchemaMeta[];
}

interface SchemaResponse {
  apps: Record<string, ModelSchemaMeta[]>;
  recent_actions: Array<{
    id: number;
    action_time: string;
    user: string;
    action_label: string;
    model: string;
    object_repr: string;
    change_message: string;
  }>;
}

interface NotificationsPayload {
  total_unread: number;
  unread_bookings: number;
  booking_conflicts: number;
  unread_contacts: number;
  unread_reviews: number;
  pending_exam_reviews?: number;
  visitors_today?: number;
  total_visitors?: number;
  total_users?: number;
}

export function CustomAdminCRMClient({ adminSlug }: { adminSlug: string }) {
  const apiBase = `/${adminSlug}/api`;

  const [authenticated, setAuthenticated] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [schema, setSchema] = useState<SchemaResponse | null>(null);
  const [notifications, setNotifications] = useState<NotificationsPayload | null>(null);
  const [selectedModel, setSelectedModel] = useState<ModelSchemaMeta | null>(null);
  const [activeView, setActiveView] = useState<"dashboard" | "model" | "grading">("dashboard");

  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [searchQ, setSearchQ] = useState("");
  const [sortCol, setSortCol] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [quickEditMode, setQuickEditMode] = useState(false);

  const [editingRecord, setEditingRecord] = useState<Record<string, unknown> | null>(null);
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [pendingFiles, setPendingFiles] = useState<Record<string, File>>({});
  const [fkOptions, setFkOptions] = useState<Record<string, Array<{ id: number; label: string }>>>({});
  const [inlinesState, setInlinesState] = useState<Record<string, Array<Record<string, unknown>>>>({});
  const [editorTab, setEditorTab] = useState<"form" | "history" | "preview">("form");
  const [newUserPassword, setNewUserPassword] = useState("");

  const [cascadePreview, setCascadePreview] = useState<Array<{ verbose_name: string; label: string }> | null>(null);
  const [toast, setToast] = useState("");

  // Quick utility widgets
  const [batchCategory, setBatchCategory] = useState("");
  const [batchCsv, setBatchCsv] = useState("");
  const [accessRawCode, setAccessRawCode] = useState("");
  const [accessCourseId, setAccessCourseId] = useState("");

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  };

  const adminFetch = async <T,>(
    subpath: string,
    init: RequestInit = {}
  ): Promise<{ ok: boolean; status: number; data: T }> => {
    const method = (init.method || "GET").toUpperCase();
    const headers = new Headers(init.headers);
    if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
      headers.set("Content-Type", "application/json");
    }
    if (!["GET", "HEAD"].includes(method)) {
      const csrf = await ensureCsrfToken();
      if (csrf) headers.set("X-CSRFToken", csrf);
    }
    const res = await fetch(`${apiBase}${subpath}`, { ...init, credentials: "include", headers });
    const data = (res.status === 204 ? {} : await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, status: res.status, data };
  };

  const loadSchemaAndBell = async () => {
    const [sRes, bRes] = await Promise.all([
      adminFetch<SchemaResponse>("/schema/"),
      adminFetch<NotificationsPayload>("/notifications/"),
    ]);
    if (sRes.ok) setSchema(sRes.data);
    if (bRes.ok) setNotifications(bRes.data);
  };

  useEffect(() => {
    void adminFetch<{ authenticated: boolean; admin_user?: { email: string } }>("/auth/verify/").then((res) => {
      if (res.ok && res.data.authenticated) {
        setAuthenticated(true);
        setAdminEmail(res.data.admin_user?.email || "");
        void loadSchemaAndBell();
      }
    });
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    const res = await adminFetch<{ admin_user?: { email: string }; detail?: string }>("/auth/login/", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    });
    if (res.ok && res.data.admin_user) {
      setAuthenticated(true);
      setAdminEmail(res.data.admin_user.email);
      await loadSchemaAndBell();
    } else {
      setLoginError(res.data.detail || "Superuser authentication failed.");
    }
  };

  const openChangelist = async (meta: ModelSchemaMeta, q = "", ordering = sortCol, year = yearFilter, month = monthFilter) => {
    setSelectedModel(meta);
    setActiveView("model");
    setSearchQ(q);
    setSelectedIds([]);
    setQuickEditMode(false);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (ordering) params.set("o", ordering);
    if (year) params.set("year", year);
    if (month) params.set("month", month);
    const qs = params.toString() ? `?${params.toString()}` : "";
    const res = await adminFetch<{ results: Array<Record<string, unknown>> }>(
      `/models/${meta.app_label}/${meta.model_name}/${qs}`
    );
    if (res.ok) setRows(res.data.results || []);
  };

  const loadFkOptions = async (target: string, query = "") => {
    const res = await adminFetch<{ results: Array<{ id: number; label: string }> }>(
      `/fk-options/${target}/?q=${encodeURIComponent(query)}`
    );
    if (res.ok) {
      setFkOptions((prev) => ({ ...prev, [target]: res.data.results || [] }));
    }
  };

  const openEditor = async (pk?: number) => {
    if (!selectedModel) return;
    setEditorTab("form");
    setNewUserPassword("");
    setPendingFiles({});
    for (const f of selectedModel.fields) {
      if (f.related_target && !fkOptions[f.related_target]) {
        void loadFkOptions(f.related_target);
      }
    }
    if (pk) {
      const res = await adminFetch<Record<string, unknown>>(
        `/models/${selectedModel.app_label}/${selectedModel.model_name}/${pk}/`
      );
      if (res.ok) {
        setEditingRecord(res.data);
        setFormValues(res.data);
        setInlinesState((res.data._inlines as Record<string, Array<Record<string, unknown>>>) || {});
      }
    } else {
      setEditingRecord({ id: null });
      setFormValues({});
      setInlinesState({});
    }
  };

  const openSingletonSettings = async (appLabel: string, modelName: string) => {
    const meta = schema?.apps[appLabel]?.find((m) => m.model_name === modelName);
    if (!meta) return;
    setSelectedModel(meta);
    setActiveView("model");
    setPendingFiles({});
    const listRes = await adminFetch<{ results: Array<Record<string, unknown>> }>(`/models/${appLabel}/${modelName}/`);
    const firstId = Number(listRes.data?.results?.[0]?.id || 1);
    const detailRes = await adminFetch<Record<string, unknown>>(`/models/${appLabel}/${modelName}/${firstId}/`);
    if (detailRes.ok) {
      setRows(listRes.data.results || []);
      setEditingRecord(detailRes.data);
      setFormValues(detailRes.data);
      setInlinesState((detailRes.data._inlines as Record<string, Array<Record<string, unknown>>>) || {});
      setEditorTab("form");
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedModel || !editingRecord) return;
    const isEdit = Boolean(editingRecord.id);
    const subpath = isEdit
      ? `/models/${selectedModel.app_label}/${selectedModel.model_name}/${editingRecord.id}/`
      : `/models/${selectedModel.app_label}/${selectedModel.model_name}/`;

    const payload: Record<string, unknown> = {};
    for (const f of selectedModel.fields) {
      if (f.read_only || f.type === "image" || f.type === "file") continue;
      if (formValues[f.name] !== undefined) {
        const val = formValues[f.name];
        payload[f.name] = typeof val === "object" && val !== null && "id" in val ? (val as { id: number }).id : val;
      }
    }

    const cleanedInlines: Record<string, Array<Record<string, unknown>>> = {};
    for (const [mname, inlineRows] of Object.entries(inlinesState)) {
      cleanedInlines[mname] = inlineRows.map((row) => {
        const cleaned: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(row)) {
          cleaned[k] = typeof v === "object" && v !== null && "id" in v ? (v as { id: number }).id : v;
        }
        return cleaned;
      });
    }
    if (Object.keys(cleanedInlines).length > 0) {
      payload._inlines = cleanedInlines;
    }

    let requestBody: BodyInit;
    if (Object.keys(pendingFiles).length > 0) {
      const fd = new FormData();
      fd.append("_payload", JSON.stringify(payload));
      for (const [fname, file] of Object.entries(pendingFiles)) {
        fd.append(fname, file);
      }
      requestBody = fd;
    } else {
      requestBody = JSON.stringify(payload);
    }

    const res = await adminFetch(subpath, {
      method: isEdit ? "PATCH" : "POST",
      body: requestBody,
    });
    if (res.ok) {
      setEditingRecord(null);
      setPendingFiles({});
      notify(isEdit ? "Record updated and logged in django_admin_log." : "Record created and logged.");
      await Promise.all([openChangelist(selectedModel, searchQ), loadSchemaAndBell()]);
    } else {
      notify("Validation error while saving.");
    }
  };

  const handleSetUserPassword = async () => {
    if (!editingRecord?.id || !newUserPassword) return;
    const res = await adminFetch<{ detail?: string }>(`/users/${editingRecord.id}/set-password/`, {
      method: "POST",
      body: JSON.stringify({ new_password: newUserPassword }),
    });
    if (res.ok) {
      setNewUserPassword("");
      notify(res.data.detail || "Password reset.");
    } else {
      notify("Password failed Django validation rules.");
    }
  };

  const handleBookingAction = async (bookingId: number, action: "accept" | "cancel") => {
    const res = await adminFetch(`/bookings/${bookingId}/${action}/`, { method: "POST" });
    if (res.ok && selectedModel) {
      notify(`Booking ${action}ed & email sent.`);
      await Promise.all([openChangelist(selectedModel, searchQ), loadSchemaAndBell()]);
    }
  };

  const handleBulkDeletePreview = async () => {
    if (!selectedModel || !selectedIds.length) return;
    const res = await adminFetch<{ cascade_objects: Array<{ verbose_name: string; label: string }> }>(
      `/models/${selectedModel.app_label}/${selectedModel.model_name}/bulk-action/`,
      { method: "POST", body: JSON.stringify({ action: "delete_selected", ids: selectedIds, dry_run: true }) }
    );
    if (res.ok) setCascadePreview(res.data.cascade_objects);
  };

  const handleConfirmCascadeDelete = async () => {
    if (!selectedModel || !selectedIds.length) return;
    const res = await adminFetch(
      `/models/${selectedModel.app_label}/${selectedModel.model_name}/bulk-action/`,
      { method: "POST", body: JSON.stringify({ action: "delete_selected", ids: selectedIds, dry_run: false }) }
    );
    if (res.ok) {
      setCascadePreview(null);
      setSelectedIds([]);
      notify("Selected objects deleted cleanly.");
      await Promise.all([openChangelist(selectedModel, searchQ), loadSchemaAndBell()]);
    }
  };

  const handleQuickEditSave = async () => {
    if (!selectedModel) return;
    const res = await adminFetch(`/models/${selectedModel.app_label}/${selectedModel.model_name}/quick-edit/`, {
      method: "POST",
      body: JSON.stringify({ rows }),
    });
    if (res.ok) {
      setQuickEditMode(false);
      notify("Quick Edit changes saved.");
      await openChangelist(selectedModel, searchQ);
    }
  };

  const handleSkillBatchAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminFetch("/skills/batch-add/", {
      method: "POST",
      body: JSON.stringify({ category_id: Number(batchCategory), skills_csv: batchCsv }),
    });
    if (res.ok) {
      setBatchCsv("");
      notify("Batch skills added.");
      await loadSchemaAndBell();
    }
  };

  const handleIssueAccessCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await adminFetch<{ code_hint: string }>("/lms/access-codes/issue/", {
      method: "POST",
      body: JSON.stringify({
        raw_code: accessRawCode,
        course_id: accessCourseId ? Number(accessCourseId) : null,
        applies_to_all_paid: !accessCourseId,
      }),
    });
    if (res.ok) {
      setAccessRawCode("");
      notify(`Issued access code (${res.data.code_hint}).`);
      await loadSchemaAndBell();
    }
  };

  const computePromoPreview = (discountPctVal: unknown): string | null => {
    if (selectedModel?.model_name !== "course") return null;
    const price = Number(formValues.discount_price || formValues.price || 0);
    const pct = Number(discountPctVal || 0);
    if (!price || Number.isNaN(pct)) return null;
    const net = Math.max(0, price * (1 - pct / 100));
    return `Net Fee: ${String(formValues.currency || "BDT")} ${net.toFixed(2)}`;
  };

  if (!authenticated) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center justify-center px-4">
        <GlassCard className="w-full space-y-5">
          <div className="text-center">
            <ShieldCheck className="mx-auto h-10 w-10 text-orange-400" />
            <h1 className="mt-2 text-2xl font-extrabold text-white">Superuser Admin CRM</h1>
            <p className="text-xs text-slate-400">Restricted Central Administration Console</p>
          </div>
          {loginError && <p className="rounded-xl bg-rose-500/15 p-3 text-xs text-rose-300">{loginError}</p>}
          <form onSubmit={handleLogin} className="space-y-4">
            <GlossyInput label="Superuser Email or Username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
            <GlossyInput label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <GlossyButton type="submit" className="w-full">Authenticate Console</GlossyButton>
          </form>
        </GlassCard>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-900/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => {
              setSelectedModel(null);
              setActiveView("dashboard");
            }}
            className="flex items-center gap-2 font-bold text-white"
          >
            <ShieldCheck className="h-5 w-5 text-orange-400" />
            <span>Portfolio V2 CRM</span>
            <span className="hidden text-xs font-normal text-slate-400 sm:inline">({adminEmail})</span>
          </button>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => setActiveView("grading")}
              className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold ${
                activeView === "grading"
                  ? "bg-emerald-600 text-white"
                  : "border border-emerald-400/40 text-emerald-300"
              }`}
            >
              <ClipboardCheck className="h-3.5 w-3.5" />
              Exam Grading ({notifications?.pending_exam_reviews ?? 0})
            </button>
            <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 hover:border-orange-400">
              Visit Portfolio <ExternalLink className="h-3 w-3" />
            </a>
            <a href="/blog" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 hover:border-pink-400">
              Visit Blog <ExternalLink className="h-3 w-3" />
            </a>
            <a href="/lms" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-white/15 px-3 py-1.5 hover:border-emerald-400">
              Visit LMS <ExternalLink className="h-3 w-3" />
            </a>
            {notifications && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500/15 px-3 py-1.5 font-semibold text-orange-300">
                <Bell className="h-3.5 w-3.5" />
                Alerts: {notifications.total_unread} (Conflicts: {notifications.booking_conflicts})
              </span>
            )}
          </div>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-xl border border-emerald-400/40 bg-slate-900 px-4 py-3 text-xs font-semibold text-emerald-300 shadow-2xl">
          {toast}
        </div>
      )}

      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-12">
        <aside className="space-y-4 lg:col-span-3">
          <GlassCard className="space-y-4 p-4">
            {schema &&
              (["core", "blog", "lms"] as const).map((appKey) =>
                schema.apps[appKey] ? (
                  <div key={appKey} className="space-y-1">
                    <h2 className="text-xs font-extrabold uppercase tracking-wider text-orange-400">
                      {appKey} App
                    </h2>
                    {schema.apps[appKey].map((m) => (
                      <button
                        key={m.model_name}
                        type="button"
                        onClick={() => void openChangelist(m)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                          activeView === "model" &&
                          selectedModel?.model_name === m.model_name &&
                          selectedModel?.app_label === m.app_label
                            ? "bg-orange-500 font-semibold text-white"
                            : "text-slate-300 hover:bg-white/10"
                        }`}
                      >
                        <span className="truncate">{m.verbose_name_plural}</span>
                        <span className="rounded-md bg-black/30 px-1.5 py-0.5 text-[10px]">{m.count}</span>
                      </button>
                    ))}
                  </div>
                ) : null
              )}
          </GlassCard>

          <GlassCard className="space-y-2 p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-400">
              <History className="h-3.5 w-3.5" /> Recent Actions
            </h3>
            <div className="space-y-2 text-[11px]">
              {(schema?.recent_actions || []).slice(0, 8).map((act) => (
                <div key={act.id} className="border-b border-white/10 pb-1.5">
                  <span className="font-semibold text-orange-300">{act.action_label}</span>{" "}
                  <span className="text-slate-200">{act.object_repr}</span>
                </div>
              ))}
            </div>
          </GlassCard>
        </aside>

        <main className="space-y-6 lg:col-span-9">
          {activeView === "grading" ? (
            <AdminGradingQueue
              apiBase={apiBase}
              onGraded={(msg) => {
                notify(msg);
                void loadSchemaAndBell();
              }}
            />
          ) : activeView === "dashboard" || !selectedModel ? (
            <div className="space-y-6">
              {notifications && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <GlassCard className="p-4">
                    <p className="text-[11px] uppercase text-slate-400">Visitors Today / Total</p>
                    <p className="mt-1 text-2xl font-extrabold text-orange-400">
                      {notifications.visitors_today ?? 0} / {notifications.total_visitors ?? 0}
                    </p>
                  </GlassCard>
                  <GlassCard className="p-4">
                    <p className="text-[11px] uppercase text-slate-400">Registered Users</p>
                    <p className="mt-1 text-2xl font-extrabold text-white">{notifications.total_users ?? 0}</p>
                  </GlassCard>
                  <GlassCard className="p-4">
                    <p className="text-[11px] uppercase text-slate-400">Booking Conflicts</p>
                    <p className={`mt-1 text-2xl font-extrabold ${notifications.booking_conflicts > 0 ? "text-rose-400" : "text-emerald-400"}`}>
                      {notifications.booking_conflicts}
                    </p>
                  </GlassCard>
                  <GlassCard className="p-4">
                    <p className="text-[11px] uppercase text-slate-400">Pending Exam Reviews</p>
                    <p className="mt-1 text-2xl font-extrabold text-amber-300">{notifications.pending_exam_reviews ?? 0}</p>
                  </GlassCard>
                </div>
              )}

              <GlassCard className="space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wider text-orange-400">
                  Three-App Site Settings (Singletons)
                </h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <GlossyButton variant="secondary" onClick={() => void openSingletonSettings("core", "coresitesettings")}>
                    Core Site Settings
                  </GlossyButton>
                  <GlossyButton variant="secondary" onClick={() => void openSingletonSettings("blog", "blogsitesettings")}>
                    Blog Site Settings
                  </GlossyButton>
                  <GlossyButton variant="secondary" onClick={() => void openSingletonSettings("lms", "lmssitesettings")}>
                    LMS Site Settings
                  </GlossyButton>
                </div>
              </GlassCard>

              <div className="grid gap-5 md:grid-cols-2">
                <GlassCard className="space-y-3">
                  <h2 className="flex items-center gap-2 font-bold text-white">
                    <Layers className="h-4 w-4 text-orange-400" /> Quick Skill Batch Adder
                  </h2>
                  <form onSubmit={handleSkillBatchAdd} className="space-y-3">
                    <GlossyInput label="Skill Category ID" value={batchCategory} onChange={(e) => setBatchCategory(e.target.value)} required />
                    <GlossyInput label="Comma-Separated Skills" placeholder="NumPy, Pandas, SciPy" value={batchCsv} onChange={(e) => setBatchCsv(e.target.value)} required />
                    <GlossyButton type="submit" className="w-full">Add Skills</GlossyButton>
                  </form>
                </GlassCard>

                <GlassCard className="space-y-3">
                  <h2 className="flex items-center gap-2 font-bold text-white">
                    <KeyRound className="h-4 w-4 text-emerald-400" /> LMS Access Code Generator
                  </h2>
                  <form onSubmit={handleIssueAccessCode} className="space-y-3">
                    <GlossyInput label="Raw Unlock Code" placeholder="QUANTUM-USER-2026" value={accessRawCode} onChange={(e) => setAccessRawCode(e.target.value)} required />
                    <GlossyInput label="Course ID (Optional; blank = All Paid)" value={accessCourseId} onChange={(e) => setAccessCourseId(e.target.value)} />
                    <GlossyButton variant="emerald" type="submit" className="w-full">Issue Hashed Access Code</GlossyButton>
                  </form>
                </GlassCard>
              </div>
            </div>
          ) : (
            <GlassCard className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold capitalize text-white">{selectedModel.verbose_name_plural}</h1>
                  <p className="text-xs text-slate-400">{selectedModel.app_label}.{selectedModel.model_name}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!selectedModel.is_singleton && (
                    <GlossyButton onClick={() => void openEditor()} className="px-3 py-1.5 text-xs">
                      <Plus className="h-3.5 w-3.5" /> Add {selectedModel.verbose_name}
                    </GlossyButton>
                  )}
                  {selectedModel.list_editable.length > 0 && (
                    <GlossyButton
                      variant={quickEditMode ? "emerald" : "secondary"}
                      onClick={() => (quickEditMode ? void handleQuickEditSave() : setQuickEditMode(true))}
                      className="px-3 py-1.5 text-xs"
                    >
                      {quickEditMode ? "Save Quick Edits" : "Quick Edit"}
                    </GlossyButton>
                  )}
                  <a
                    href={`${apiBase}/models/${selectedModel.app_label}/${selectedModel.model_name}/?export=csv`}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/15 px-3 text-xs font-semibold hover:border-orange-400"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </a>
                  <a
                    href={`${apiBase}/models/${selectedModel.app_label}/${selectedModel.model_name}/?export=json`}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-white/15 px-3 text-xs font-semibold hover:border-orange-400"
                  >
                    <Download className="h-3.5 w-3.5" /> JSON
                  </a>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void openChangelist(selectedModel, searchQ);
                  }}
                  className="flex flex-1 gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <GlossyInput
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                      placeholder="Search records..."
                      className="pl-9"
                    />
                  </div>
                  <GlossyButton type="submit" variant="secondary">Search</GlossyButton>
                </form>

                {selectedModel.date_hierarchy && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={yearFilter}
                      onChange={(e) => setYearFilter(e.target.value)}
                      placeholder="Year (YYYY)"
                      className="glossy-field w-28 rounded-xl px-3 py-2 text-xs"
                    />
                    <input
                      value={monthFilter}
                      onChange={(e) => setMonthFilter(e.target.value)}
                      placeholder="Month (1-12)"
                      className="glossy-field w-24 rounded-xl px-3 py-2 text-xs"
                    />
                    <GlossyButton
                      variant="secondary"
                      onClick={() => void openChangelist(selectedModel, searchQ, sortCol, yearFilter, monthFilter)}
                      className="min-h-[38px] px-3 py-1 text-xs"
                    >
                      Filter Date
                    </GlossyButton>
                  </div>
                )}

                {selectedIds.length > 0 && (
                  <GlossyButton variant="danger" onClick={handleBulkDeletePreview}>
                    <Trash2 className="h-4 w-4" /> Delete ({selectedIds.length})
                  </GlossyButton>
                )}
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-900/90 text-slate-400">
                    <tr>
                      <th className="p-3">Select</th>
                      <th className="p-3">Record</th>
                      {quickEditMode &&
                        selectedModel.list_editable.map((col) => (
                          <th key={col} className="p-3 uppercase">{col}</th>
                        ))}
                      {selectedModel.model_name === "promocode" && <th className="p-3">Fee & Discount</th>}
                      {selectedModel.model_name === "servicebooking" && <th className="p-3">Conflict & Actions</th>}
                      <th className="p-3 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {rows.map((r, rowIdx) => {
                      const pk = Number(r.id);
                      const checked = selectedIds.includes(pk);
                      return (
                        <tr key={pk} className="hover:bg-white/5">
                          <td className="p-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedIds(
                                  e.target.checked ? [...selectedIds, pk] : selectedIds.filter((id) => id !== pk)
                                )
                              }
                            />
                          </td>
                          <td className="p-3 font-medium text-white">{String(r.__str__ || `#${pk}`)}</td>
                          {quickEditMode &&
                            selectedModel.list_editable.map((col) => {
                              const val = r[col];
                              return (
                                <td key={col} className="p-2">
                                  {typeof val === "boolean" ? (
                                    <input
                                      type="checkbox"
                                      checked={val}
                                      onChange={(e) => {
                                        const next = [...rows];
                                        next[rowIdx] = { ...r, [col]: e.target.checked };
                                        setRows(next);
                                      }}
                                    />
                                  ) : (
                                    <input
                                      value={String(val ?? "")}
                                      onChange={(e) => {
                                        const next = [...rows];
                                        next[rowIdx] = { ...r, [col]: e.target.value };
                                        setRows(next);
                                      }}
                                      className="glossy-field w-24 rounded-lg px-2 py-1 text-xs"
                                    />
                                  )}
                                </td>
                              );
                            })}
                          {selectedModel.model_name === "promocode" && (
                            <td className="p-3 text-emerald-300">
                              Code: {String(r.code)} • Discount: {String(r.discount_percentage)}%
                            </td>
                          )}
                          {selectedModel.model_name === "servicebooking" && (
                            <td className="flex flex-wrap items-center gap-1.5 p-3">
                              {Number(r.conflict_count || 0) > 0 ? (
                                <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                                  Conflict ({String(r.conflict_count)})
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">
                                  No Conflict
                                </span>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleBookingAction(pk, "accept")}
                                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-[11px] text-white"
                              >
                                <Check className="h-3 w-3" /> Accept
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleBookingAction(pk, "cancel")}
                                className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-1 text-[11px] text-white"
                              >
                                <X className="h-3 w-3" /> Cancel
                              </button>
                            </td>
                          )}
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => void openEditor(pk)}
                              className="rounded-lg border border-white/15 px-3 py-1 text-orange-300 hover:border-orange-400"
                            >
                              Change
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </GlassCard>
          )}
        </main>
      </div>

      {/* Add / Change Form Modal with Nested Inlines, History & Blog Preview */}
      <BottomSheetModal
        open={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        title={editingRecord?.id ? `Edit ${selectedModel?.verbose_name}` : `Add ${selectedModel?.verbose_name}`}
        maxWidth="max-w-3xl"
      >
        {selectedModel && editingRecord && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 border-b border-white/10 pb-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setEditorTab("form")}
                className={`rounded-lg px-3 py-1.5 ${editorTab === "form" ? "bg-orange-500 text-white" : "text-slate-300"}`}
              >
                Fields & Inlines ({selectedModel.inlines?.length ?? 0})
              </button>
              {Boolean(editingRecord.id) && (
                <button
                  type="button"
                  onClick={() => setEditorTab("history")}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 ${
                    editorTab === "history" ? "bg-orange-500 text-white" : "text-slate-300"
                  }`}
                >
                  <History className="h-3.5 w-3.5" /> History
                </button>
              )}
              {selectedModel.model_name === "blogpost" && (
                <button
                  type="button"
                  onClick={() => setEditorTab("preview")}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 ${
                    editorTab === "preview" ? "bg-pink-500 text-white" : "text-slate-300"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" /> Paragraph & Image Preview
                </button>
              )}
            </div>

            {editorTab === "history" ? (
              <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                {((editingRecord._history as Array<{ id: number; action_time: string; user: string; change_message: string }>) || [])
                  .length === 0 ? (
                  <p className="text-slate-400">No history entries recorded yet.</p>
                ) : (
                  (editingRecord._history as Array<{ id: number; action_time: string; user: string; change_message: string }>).map(
                    (h) => (
                      <div key={h.id} className="rounded-xl border border-white/10 p-2.5">
                        <p className="font-semibold text-orange-300">{h.user} • {new Date(h.action_time).toLocaleString()}</p>
                        <p className="text-slate-300">{h.change_message}</p>
                      </div>
                    )
                  )
                )}
              </div>
            ) : editorTab === "preview" ? (
              <div className="max-h-80 overflow-y-auto rounded-xl border border-white/10 bg-slate-950 p-4">
                <RichMediaRenderer html={String(formValues.content || "")} />
              </div>
            ) : (
              <form onSubmit={handleSaveRecord} className="space-y-4">
                {selectedModel.fields.map((field) => {
                  if (field.read_only) return null;
                  const rawVal = formValues[field.name];
                  const strVal =
                    rawVal && typeof rawVal === "object" && "id" in rawVal
                      ? String((rawVal as { id: number }).id)
                      : String(rawVal ?? "");

                  if (field.type === "image" || field.type === "file") {
                    const currentUrl = typeof rawVal === "string" ? rawVal : null;
                    return (
                      <div key={field.name} className="space-y-1.5 rounded-xl border border-white/10 p-3 text-xs">
                        <span className="block font-semibold uppercase tracking-wide text-slate-400">{field.label}</span>
                        {currentUrl && field.type === "image" && (
                          <img src={currentUrl} alt={field.label} className="h-20 w-20 rounded-lg object-cover" />
                        )}
                        {currentUrl && field.type === "file" && (
                          <a href={currentUrl} target="_blank" rel="noopener noreferrer" className="text-orange-300 underline">
                            View Current File
                          </a>
                        )}
                        <input
                          type="file"
                          accept={field.type === "image" ? "image/*" : undefined}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) setPendingFiles({ ...pendingFiles, [field.name]: file });
                          }}
                          className="block w-full text-xs text-slate-300"
                        />
                      </div>
                    );
                  }

                  if (field.type === "foreign_key" && field.related_target) {
                    const opts = fkOptions[field.related_target] || [];
                    return (
                      <GlossySelect
                        key={field.name}
                        label={field.label}
                        value={strVal}
                        onChange={(e) => setFormValues({ ...formValues, [field.name]: e.target.value })}
                      >
                        <option value="">-- Select {field.label} --</option>
                        {opts.map((opt) => (
                          <option key={opt.id} value={String(opt.id)}>{opt.label}</option>
                        ))}
                      </GlossySelect>
                    );
                  }

                  if (field.type === "boolean") {
                    return (
                      <label key={field.name} className="flex items-center gap-2 text-sm text-slate-200">
                        <input
                          type="checkbox"
                          checked={Boolean(rawVal)}
                          onChange={(e) => setFormValues({ ...formValues, [field.name]: e.target.checked })}
                        />
                        <span>{field.label}</span>
                      </label>
                    );
                  }
                  if (field.choices) {
                    return (
                      <GlossySelect
                        key={field.name}
                        label={field.label}
                        value={strVal}
                        onChange={(e) => setFormValues({ ...formValues, [field.name]: e.target.value })}
                      >
                        {field.choices.map((ch) => (
                          <option key={ch.value} value={ch.value}>{ch.label}</option>
                        ))}
                      </GlossySelect>
                    );
                  }
                  if (field.type === "text" || field.type === "json") {
                    return (
                      <GlossyTextarea
                        key={field.name}
                        label={field.label}
                        rows={3}
                        value={typeof rawVal === "object" ? JSON.stringify(rawVal) : strVal}
                        onChange={(e) => setFormValues({ ...formValues, [field.name]: e.target.value })}
                      />
                    );
                  }
                  return (
                    <GlossyInput
                      key={field.name}
                      label={field.label}
                      value={strVal}
                      onChange={(e) => setFormValues({ ...formValues, [field.name]: e.target.value })}
                    />
                  );
                })}

                {/* Nested Inline Editors (PromoCode + Fee Preview, Modules, Images, Options, Navbar) */}
                {(selectedModel.inlines || []).map((inl) => {
                  const currentRows = inlinesState[inl.model_name] || [];
                  return (
                    <div key={inl.model_name} className="space-y-2 rounded-2xl border border-white/15 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase text-orange-400">{inl.verbose_name_plural}</h3>
                        <button
                          type="button"
                          onClick={() =>
                            setInlinesState({
                              ...inlinesState,
                              [inl.model_name]: [...currentRows, {}],
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/20"
                        >
                          <Plus className="h-3 w-3" /> Add Row
                        </button>
                      </div>

                      {currentRows.map((row, idx) => {
                        const preview =
                          inl.model_name === "promocode" ? computePromoPreview(row.discount_percentage) : null;
                        return (
                          <div key={idx} className="space-y-2 rounded-xl border border-white/10 p-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-slate-300">
                                Row #{idx + 1} {preview && <span className="ml-2 text-emerald-400">({preview})</span>}
                              </span>
                              <label className="inline-flex items-center gap-1 text-rose-400">
                                <input
                                  type="checkbox"
                                  checked={Boolean(row._delete)}
                                  onChange={(e) => {
                                    const copy = [...currentRows];
                                    copy[idx] = { ...row, _delete: e.target.checked };
                                    setInlinesState({ ...inlinesState, [inl.model_name]: copy });
                                  }}
                                />
                                Delete
                              </label>
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {inl.fields.map((inf) => {
                                if (inf.read_only || inf.type === "image" || inf.type === "file") return null;
                                const rval = row[inf.name];
                                return inf.type === "boolean" ? (
                                  <label key={inf.name} className="flex items-center gap-2 text-xs">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(rval)}
                                      onChange={(e) => {
                                        const copy = [...currentRows];
                                        copy[idx] = { ...row, [inf.name]: e.target.checked };
                                        setInlinesState({ ...inlinesState, [inl.model_name]: copy });
                                      }}
                                    />
                                    <span>{inf.label}</span>
                                  </label>
                                ) : (
                                  <GlossyInput
                                    key={inf.name}
                                    label={inf.label}
                                    value={
                                      rval && typeof rval === "object" && "id" in rval
                                        ? String((rval as { id: number }).id)
                                        : String(rval ?? "")
                                    }
                                    onChange={(e) => {
                                      const copy = [...currentRows];
                                      copy[idx] = { ...row, [inf.name]: e.target.value };
                                      setInlinesState({ ...inlinesState, [inl.model_name]: copy });
                                    }}
                                  />
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}

                {/* User Set Password modal action */}
                {selectedModel.model_name === "user" && Boolean(editingRecord.id) && (
                  <div className="flex items-end gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                    <div className="flex-1">
                      <GlossyInput
                        label="Reset User Password"
                        type="password"
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                      />
                    </div>
                    <GlossyButton type="button" variant="secondary" onClick={handleSetUserPassword}>
                      Set Password
                    </GlossyButton>
                  </div>
                )}

                <GlossyButton type="submit" className="w-full">Save Record</GlossyButton>
              </form>
            )}
          </div>
        )}
      </BottomSheetModal>

      <BottomSheetModal
        open={Boolean(cascadePreview)}
        onClose={() => setCascadePreview(null)}
        title="Confirm Cascade Deletion"
      >
        {cascadePreview && (
          <div className="space-y-4">
            <p className="text-xs text-rose-300">
              The following objects and related child records will be permanently deleted:
            </p>
            <ul className="max-h-60 space-y-1 overflow-y-auto rounded-xl bg-slate-950 p-3 text-xs">
              {cascadePreview.map((item, idx) => (
                <li key={idx}>• {item.verbose_name}: {item.label}</li>
              ))}
            </ul>
            <div className="flex gap-2">
              <GlossyButton variant="secondary" onClick={() => setCascadePreview(null)} className="flex-1">
                Cancel
              </GlossyButton>
              <GlossyButton variant="danger" onClick={handleConfirmCascadeDelete} className="flex-1">
                Yes, Delete All
              </GlossyButton>
            </div>
          </div>
        )}
      </BottomSheetModal>
    </div>
  );
}
