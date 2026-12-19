"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  BookOpen,
  Briefcase,
  Check,
  ClipboardCheck,
  Download,
  ExternalLink,
  GraduationCap,
  History,
  KeyRound,
  Layers,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { AdminGradingQueue } from "@/components/admin/AdminGradingQueue";
import { BlogPostStudio } from "@/components/admin/BlogPostStudio";
import {
  GlassCard,
  GlossyButton,
  GlossyInput,
  GlossySelect,
  GlossyTextarea,
} from "@/components/ui/GlassPrimitives";
import { BottomSheetModal } from "@/components/ui/NavigationHelpers";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { apiRequest, ensureCsrfToken, formatApiError } from "@/lib/clientApi";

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

interface FilterSpecMeta {
  name: string;
  label: string;
  type: string;
  options: Array<{ value: string; label: string }>;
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
  list_filter?: string[];
  filter_specs?: FilterSpecMeta[];
  fields: FieldDescriptor[];
  date_hierarchy?: string | null;
  inlines: InlineSchemaMeta[];
}

export interface AdminSchemaResponse {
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

export interface AdminNotificationsPayload {
  total_unread: number;
  unread_bookings: number;
  booking_conflicts: number;
  unread_contacts: number;
  unread_reviews: number;
  pending_exam_reviews?: number;
  visitors_today?: number;
  total_visitors?: number;
  total_users?: number;
  blog_views_today?: number;
  total_blog_views?: number;
  published_blog_posts?: number;
  total_blog_comments?: number;
}

export type CrmAppKey = "core" | "blog" | "lms";

function resolveAppGroup(appLabel: string): CrmAppKey {
  if (appLabel === "blog") return "blog";
  if (appLabel === "lms") return "lms";
  return "core";
}

function getAppLabelText(appKey: CrmAppKey): string {
  if (appKey === "core") return "Core App";
  if (appKey === "blog") return "Blog App";
  return "LMS App";
}

function getAppActiveClass(appKey: CrmAppKey | null): string {
  if (appKey === "blog") return "crm-active-blog";
  if (appKey === "lms") return "crm-active-lms";
  return "crm-active-core";
}

function getAppSoftClass(appKey: CrmAppKey | null): string {
  if (appKey === "blog") return "crm-soft-blog";
  if (appKey === "lms") return "crm-soft-lms";
  return "crm-soft-core";
}

function getAppAccentVar(appKey: CrmAppKey | null): string {
  if (appKey === "blog") return "var(--crm-blog-accent)";
  if (appKey === "lms") return "var(--crm-lms-accent)";
  return "var(--crm-core-accent)";
}

export function CustomAdminCRMClient({
  adminSlug,
  initialAuthenticated = false,
  initialSchema = null,
  initialNotifications = null,
  initialApp = null,
  initialView = "dashboard",
  initialModel = null,
  initialQ = "",
  initialOrdering = "",
  initialPage = 1,
}: {
  adminSlug: string;
  initialAuthenticated?: boolean;
  initialSchema?: AdminSchemaResponse | null;
  initialNotifications?: AdminNotificationsPayload | null;
  initialApp?: CrmAppKey | null;
  initialView?: "dashboard" | "model" | "grading" | "history";
  initialModel?: ModelSchemaMeta | null;
  initialQ?: string;
  initialOrdering?: string;
  initialPage?: number;
}) {
  const apiBase = `/${adminSlug}/api`;

  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [adminEmail, setAdminEmail] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [schema, setSchema] = useState<AdminSchemaResponse | null>(initialSchema);
  const [notifications, setNotifications] = useState<AdminNotificationsPayload | null>(initialNotifications);
  const [selectedApp, setSelectedApp] = useState<CrmAppKey | null>(initialApp);
  const [selectedModel, setSelectedModel] = useState<ModelSchemaMeta | null>(initialModel);
  const [activeView, setActiveView] = useState<"dashboard" | "model" | "grading" | "history">(initialView);

  const [historyDateFrom, setHistoryDateFrom] = useState("");
  const [historyDateTo, setHistoryDateTo] = useState("");
  const [historyTopic, setHistoryTopic] = useState("all");
  const [historyAction, setHistoryAction] = useState("all");
  const [historyQ, setHistoryQ] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyResults, setHistoryResults] = useState<
    Array<{
      id: number;
      action_time: string;
      user: string;
      action_flag: number;
      action_label: string;
      model: string;
      object_id: string;
      object_repr: string;
      change_message: string;
    }>
  >([]);
  const [historyCount, setHistoryCount] = useState(0);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historySearched, setHistorySearched] = useState(false);

  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(initialPage);
  const [pageSize] = useState(25);
  const [searchQ, setSearchQ] = useState(initialQ);
  const [sortCol, setSortCol] = useState(initialOrdering);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [yearFilter, setYearFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [dayFilter, setDayFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [quickEditMode, setQuickEditMode] = useState(false);

  const [editingRecord, setEditingRecord] = useState<Record<string, unknown> | null>(null);
  const [formValues, setFormValues] = useState<Record<string, unknown>>({});
  const [pendingFiles, setPendingFiles] = useState<Record<string, File>>({});
  const [pendingInlineFiles, setPendingInlineFiles] = useState<Record<string, File>>({});
  const [fkOptions, setFkOptions] = useState<Record<string, Array<{ id: number; label: string }>>>({});
  const [m2mSearch, setM2mSearch] = useState<Record<string, string>>({});
  const [inlinesState, setInlinesState] = useState<Record<string, Array<Record<string, unknown>>>>({});
  const [editorTab, setEditorTab] = useState<"form" | "history">("form");
  const [savingRecord, setSavingRecord] = useState(false);
  const [newUserPassword, setNewUserPassword] = useState("");
  const [confirmUserPassword, setConfirmUserPassword] = useState("");
  const [adminPwModalOpen, setAdminPwModalOpen] = useState(false);
  const [adminOldPw, setAdminOldPw] = useState("");
  const [adminNewPw, setAdminNewPw] = useState("");
  const [adminConfirmPw, setAdminConfirmPw] = useState("");
  const [adminPwError, setAdminPwError] = useState("");
  const [adminPwBusy, setAdminPwBusy] = useState(false);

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
    const runFetch = async (forceFreshCsrf = false) => {
      const headers = new Headers(init.headers);
      if (!headers.has("Content-Type") && !(init.body instanceof FormData)) {
        headers.set("Content-Type", "application/json");
      }
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const csrf = await ensureCsrfToken(forceFreshCsrf);
        if (csrf) headers.set("X-CSRFToken", csrf);
      }
      return fetch(`${apiBase}${subpath}`, { ...init, credentials: "include", headers });
    };

    let res = await runFetch(false);
    if (res.status === 403 && !["GET", "HEAD", "OPTIONS"].includes(method)) {
      res = await runFetch(true);
    }
    if (res.status === 401 && !subpath.startsWith("/auth/")) {
      setAuthenticated(false);
    }
    const data = (res.status === 204 ? {} : await res.json().catch(() => ({}))) as T;
    return { ok: res.ok, status: res.status, data };
  };

  const syncCrmUrl = (opts: {
    app?: CrmAppKey | null;
    view?: "dashboard" | "model" | "grading" | "history";
    model?: ModelSchemaMeta | null;
    q?: string;
    page?: number;
    ordering?: string;
  }) => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams();
    if (opts.app) sp.set("app", opts.app);
    if (opts.view === "grading") {
      sp.set("view", "grading");
    } else if (opts.view === "history") {
      sp.set("view", "history");
    } else if (opts.view === "model" && opts.model) {
      sp.set("view", "model");
      sp.set("model", `${opts.model.app_label}/${opts.model.model_name}`);
      if (opts.q) sp.set("q", opts.q);
      if (opts.page && opts.page > 1) sp.set("page", String(opts.page));
      if (opts.ordering) sp.set("o", opts.ordering);
    }
    const qs = sp.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  };

  const getModelsForApp = (schemaData: AdminSchemaResponse | null, appKey: CrmAppKey): ModelSchemaMeta[] => {
    if (!schemaData) return [];
    if (appKey === "core") {
      return [...(schemaData.apps.core || []), ...(schemaData.apps.auth || [])];
    }
    return schemaData.apps[appKey] || [];
  };

  const getModelCount = (appLabel: string, modelName: string): number => {
    return schema?.apps[appLabel]?.find((m) => m.model_name === modelName)?.count ?? 0;
  };

  const loadSchemaAndBell = async (hydrateFromUrl = false) => {
    const [sRes, bRes] = await Promise.all([
      adminFetch<AdminSchemaResponse>("/schema/"),
      adminFetch<AdminNotificationsPayload>("/notifications/"),
    ]);
    if (bRes.ok) setNotifications(bRes.data);
    if (!sRes.ok) return;

    setSchema(sRes.data);
    if (!hydrateFromUrl || typeof window === "undefined") return;

    const sp = new URLSearchParams(window.location.search);
    const paramApp = sp.get("app");
    const validApp: CrmAppKey | null =
      paramApp === "core" || paramApp === "blog" || paramApp === "lms" ? paramApp : null;
    const paramView = sp.get("view");
    const paramModel = sp.get("model");

    if (paramView === "grading") {
      setSelectedApp(validApp || "lms");
      setSelectedModel(null);
      setActiveView("grading");
      return;
    }

    if (paramView === "history") {
      setSelectedApp(validApp);
      setSelectedModel(null);
      setHistoryTopic(validApp || "all");
      setActiveView("history");
      return;
    }

    if (paramModel && paramModel.includes("/")) {
      const [mApp, mName] = paramModel.split("/", 2);
      const foundMeta = sRes.data.apps[mApp]?.find((m) => m.model_name === mName);
      if (foundMeta) {
        const resolvedApp = validApp || resolveAppGroup(foundMeta.app_label);
        const initialQ = sp.get("q") || "";
        const initialOrdering = sp.get("o") || "";
        const initialPage = Math.max(1, Number(sp.get("page") || "1") || 1);
        setSelectedApp(resolvedApp);
        await openChangelist(foundMeta, initialQ, initialOrdering, "", "", {}, initialPage, "", false, true);
        return;
      }
    }

    if (validApp) {
      setSelectedApp(validApp);
      setSelectedModel(null);
      setActiveView("dashboard");
    } else {
      setSelectedApp(null);
      setSelectedModel(null);
      setActiveView("dashboard");
    }
  };

  useEffect(() => {
    if (initialAuthenticated && initialSchema) {
      if (initialView === "model" && initialModel) {
        void openChangelist(initialModel, initialQ, initialOrdering, "", "", {}, initialPage, "", false, true);
      }
      return;
    }
    void adminFetch<{ authenticated: boolean; admin_user?: { email: string } }>("/auth/verify/").then(async (res) => {
      if (res.ok && res.data.authenticated) {
        setAuthenticated(true);
        setAdminEmail(res.data.admin_user?.email || "");
        await loadSchemaAndBell(true);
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
      await loadSchemaAndBell(true);
    } else {
      setLoginError(res.data.detail || "Superuser authentication failed.");
    }
  };

  const handleLogout = async () => {
    await adminFetch("/auth/logout/", { method: "POST" }).catch(() => null);
    setAuthenticated(false);
    setAdminEmail("");
    setSchema(null);
    setSelectedApp(null);
    setSelectedModel(null);
    setActiveView("dashboard");
    syncCrmUrl({});
  };

  const resetToDashboard = () => {
    setSelectedApp(null);
    setSelectedModel(null);
    setActiveView("dashboard");
    syncCrmUrl({});
  };

  const handleSelectApp = (appKey: CrmAppKey) => {
    setSelectedApp(appKey);
    setSelectedModel(null);
    setActiveView("dashboard");
    syncCrmUrl({ app: appKey, view: "dashboard" });
  };

  const openGradingQueue = () => {
    setSelectedApp("lms");
    setSelectedModel(null);
    setActiveView("grading");
    syncCrmUrl({ app: "lms", view: "grading" });
  };

  const openActivityHistory = () => {
    setSelectedModel(null);
    setHistoryTopic(selectedApp || "all");
    setActiveView("history");
    syncCrmUrl({ ...(selectedApp ? { app: selectedApp } : {}), view: "history" });
  };

  const loadActivityHistory = async (targetPage = 1) => {
    setHistoryBusy(true);
    const params = new URLSearchParams();
    if (historyDateFrom) params.set("date_from", historyDateFrom);
    if (historyDateTo) params.set("date_to", historyDateTo);
    if (historyTopic && historyTopic !== "all") params.set("topic", historyTopic);
    if (historyAction && historyAction !== "all") params.set("action", historyAction);
    if (historyQ.trim()) params.set("q", historyQ.trim());
    params.set("page", String(targetPage));
    params.set("page_size", "25");

    const res = await adminFetch<{
      count: number;
      page: number;
      results: typeof historyResults;
      detail?: string;
    }>(`/activity-history/?${params.toString()}`);

    setHistoryBusy(false);
    setHistorySearched(true);
    if (res.ok) {
      setHistoryResults(res.data.results || []);
      setHistoryCount(res.data.count || 0);
      setHistoryPage(res.data.page || targetPage);
    } else {
      notify(res.data.detail || "Unable to query activity history.");
    }
  };

  const openChangelist = async (
    meta: ModelSchemaMeta,
    q = "",
    ordering = sortCol,
    year = yearFilter,
    month = monthFilter,
    filters = filterValues,
    targetPage = 1,
    day = dayFilter,
    shouldSyncUrl = true,
    preserveIncomingFilters = false
  ) => {
    const modelChanged =
      !preserveIncomingFilters &&
      (selectedModel?.app_label !== meta.app_label || selectedModel?.model_name !== meta.model_name);
    const effectiveFilters = modelChanged ? {} : filters;
    const effectiveOrdering = modelChanged ? "" : ordering;
    if (modelChanged) {
      setFilterValues({});
      setSortCol("");
      setYearFilter("");
      setMonthFilter("");
      setDayFilter("");
    } else if (preserveIncomingFilters) {
      setSortCol(ordering);
    }
    const targetApp = resolveAppGroup(meta.app_label);
    setSelectedApp(targetApp);
    setSelectedModel(meta);
    setActiveView("model");
    setSearchQ(q);
    setPage(targetPage);
    setSelectedIds([]);
    setQuickEditMode(false);
    if (shouldSyncUrl) {
      syncCrmUrl({
        app: targetApp,
        view: "model",
        model: meta,
        q,
        page: targetPage,
        ordering: effectiveOrdering,
      });
    }
    const params = new URLSearchParams();
    params.set("page", String(targetPage));
    params.set("page_size", String(pageSize));
    if (q) params.set("q", q);
    if (effectiveOrdering) params.set("o", effectiveOrdering);
    if (!modelChanged && year) params.set("year", year);
    if (!modelChanged && month) params.set("month", month);
    if (!modelChanged && day) params.set("day", day);
    for (const [fk, fv] of Object.entries(effectiveFilters)) {
      if (fv !== "") params.set(fk, fv);
    }
    const qs = params.toString() ? `?${params.toString()}` : "";
    const res = await adminFetch<{ count?: number; results: Array<Record<string, unknown>> }>(
      `/models/${meta.app_label}/${meta.model_name}/${qs}`
    );
    if (res.ok) {
      setRows(res.data.results || []);
      setTotalCount(Number(res.data.count ?? (res.data.results || []).length));
    }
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
    setConfirmUserPassword("");
    setPendingFiles({});
    setPendingInlineFiles({});
    setM2mSearch({});
    for (const f of selectedModel.fields) {
      if (f.related_target && !fkOptions[f.related_target]) {
        void loadFkOptions(f.related_target);
      }
    }
    for (const inl of selectedModel.inlines || []) {
      for (const inf of inl.fields) {
        if (inf.related_target && !fkOptions[inf.related_target]) {
          void loadFkOptions(inf.related_target);
        }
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
      const defaults: Record<string, unknown> = {};
      for (const f of selectedModel.fields) {
        if (!f.read_only && f.choices && f.choices.length > 0) {
          defaults[f.name] = f.choices[0].value;
        }
      }
      setEditingRecord({ id: null });
      setFormValues(defaults);
      setInlinesState({});
    }
  };

  const openSingletonSettings = async (appLabel: string, modelName: string) => {
    const meta = schema?.apps[appLabel]?.find((m) => m.model_name === modelName);
    if (!meta) return;
    const targetApp = resolveAppGroup(meta.app_label);
    setSelectedApp(targetApp);
    setSelectedModel(meta);
    setActiveView("model");
    syncCrmUrl({ app: targetApp, view: "model", model: meta });
    setPendingFiles({});
    setPendingInlineFiles({});
    for (const f of meta.fields) {
      if (f.related_target && !fkOptions[f.related_target]) {
        void loadFkOptions(f.related_target);
      }
    }
    const listRes = await adminFetch<{ results: Array<Record<string, unknown>> }>(`/models/${appLabel}/${modelName}/`);
    let targetId = Number(listRes.data?.results?.[0]?.id || 0);
    if (!targetId) {
      const createRes = await adminFetch<Record<string, unknown>>(`/models/${appLabel}/${modelName}/`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      if (createRes.ok && createRes.data.id) {
        targetId = Number(createRes.data.id);
      }
    }
    if (!targetId) {
      notify("Unable to load singleton settings.");
      return;
    }
    const detailRes = await adminFetch<Record<string, unknown>>(`/models/${appLabel}/${modelName}/${targetId}/`);
    if (detailRes.ok) {
      setRows(listRes.data.results || [detailRes.data]);
      setEditingRecord(detailRes.data);
      setFormValues(detailRes.data);
      setInlinesState((detailRes.data._inlines as Record<string, Array<Record<string, unknown>>>) || {});
      setEditorTab("form");
    } else {
      notify(formatApiError(detailRes.data, "Failed to load singleton settings."));
    }
  };

  const quickCreateBlogOption = async (
    target: "blog/blogcategory" | "blog/blogtag",
    name: string
  ): Promise<{ id: number; label: string } | null> => {
    const body =
      target === "blog/blogcategory"
        ? { name, badge_color: "#f97316", is_active: true }
        : { name };
    const res = await adminFetch<Record<string, unknown>>(`/models/${target}/`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (res.ok && res.data?.id) {
      const opt = { id: Number(res.data.id), label: String(res.data.__str__ || res.data.name || name) };
      setFkOptions((prev) => ({
        ...prev,
        [target]: [...(prev[target] || []), opt],
      }));
      notify(`Created ${opt.label}.`);
      return opt;
    }
    notify(formatApiError(res.data, "Unable to create option."));
    return null;
  };

  const saveRecordPayload = async (statusOverride?: "draft" | "published") => {
    if (!selectedModel || !editingRecord || savingRecord) return;
    setSavingRecord(true);
    const isEdit = Boolean(editingRecord.id);
    const subpath = isEdit
      ? `/models/${selectedModel.app_label}/${selectedModel.model_name}/${editingRecord.id}/`
      : `/models/${selectedModel.app_label}/${selectedModel.model_name}/`;

    const payload: Record<string, unknown> = {};
    for (const f of selectedModel.fields) {
      if (f.read_only || f.type === "image" || f.type === "file") continue;
      if (formValues[f.name] !== undefined) {
        const val = formValues[f.name];
        if (f.type === "many_to_many" && Array.isArray(val)) {
          payload[f.name] = val.map((item) =>
            typeof item === "object" && item !== null && "id" in item ? Number((item as { id: number }).id) : Number(item)
          );
        } else {
          payload[f.name] = typeof val === "object" && val !== null && "id" in val ? (val as { id: number }).id : val;
        }
      }
    }
    if (statusOverride) {
      payload.status = statusOverride;
    }

    const cleanedInlines: Record<string, Array<Record<string, unknown>>> = {};
    for (const [mname, inlineRows] of Object.entries(inlinesState)) {
      const filteredRows =
        mname === "blogpostreference"
          ? inlineRows.filter((r) => Boolean(r.id) || String(r.title || "").trim().length > 0)
          : inlineRows;
      cleanedInlines[mname] = filteredRows.map((row) => {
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
    const hasFiles = Object.keys(pendingFiles).length > 0 || Object.keys(pendingInlineFiles).length > 0;
    if (hasFiles) {
      const fd = new FormData();
      fd.append("_payload", JSON.stringify(payload));
      for (const [fname, file] of Object.entries(pendingFiles)) {
        fd.append(fname, file);
      }
      for (const [ifname, file] of Object.entries(pendingInlineFiles)) {
        fd.append(ifname, file);
      }
      requestBody = fd;
    } else {
      requestBody = JSON.stringify(payload);
    }

    const res = await adminFetch(subpath, {
      method: isEdit ? "PATCH" : "POST",
      body: requestBody,
    });
    setSavingRecord(false);
    if (res.ok) {
      setEditingRecord(null);
      setPendingFiles({});
      setPendingInlineFiles({});
      notify(isEdit ? "Record updated and logged in django_admin_log." : "Record created and logged.");
      await Promise.all([openChangelist(selectedModel, searchQ, sortCol, yearFilter, monthFilter, filterValues, page), loadSchemaAndBell()]);
    } else {
      notify(formatApiError(res.data, "Validation error while saving."));
    }
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveRecordPayload();
  };

  const handleSetUserPassword = async () => {
    if (!editingRecord?.id || !newUserPassword) return;
    if (newUserPassword !== confirmUserPassword) {
      notify("New password and confirmation password do not match.");
      return;
    }
    const res = await adminFetch<{ detail?: string }>(`/users/${editingRecord.id}/set-password/`, {
      method: "POST",
      body: JSON.stringify({ new_password: newUserPassword, confirm_password: confirmUserPassword }),
    });
    if (res.ok) {
      setNewUserPassword("");
      setConfirmUserPassword("");
      notify(res.data.detail || "Password reset.");
    } else {
      notify(formatApiError(res.data, "Password failed Django validation rules."));
    }
  };

  const handleChangeOwnAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminPwError("");
    if (adminNewPw !== adminConfirmPw) {
      setAdminPwError("New password and confirmation password do not match.");
      return;
    }
    if (adminNewPw === adminOldPw) {
      setAdminPwError("New password must be different from your current password.");
      return;
    }
    setAdminPwBusy(true);
    const res = await apiRequest<{ detail?: string }>("/api/v1/auth/change-password/", {
      method: "POST",
      body: JSON.stringify({
        old_password: adminOldPw,
        new_password: adminNewPw,
        confirm_password: adminConfirmPw,
      }),
    });
    setAdminPwBusy(false);
    if (res.ok) {
      setAdminOldPw("");
      setAdminNewPw("");
      setAdminConfirmPw("");
      setAdminPwModalOpen(false);
      notify(res.data.detail || "Administrator password updated successfully.");
    } else {
      setAdminPwError(formatApiError(res.data, "Current password is wrong or new password is too weak."));
    }
  };

  const handleBookingAction = async (bookingId: number, action: "accept" | "cancel") => {
    const res = await adminFetch(`/bookings/${bookingId}/${action}/`, { method: "POST" });
    if (res.ok && selectedModel) {
      notify(`Booking ${action}ed & email sent.`);
      await Promise.all([openChangelist(selectedModel, searchQ), loadSchemaAndBell()]);
    } else {
      notify(formatApiError(res.data, `Unable to ${action} booking.`));
    }
  };

  const handleBulkDeletePreview = async (explicitIds?: number[]) => {
    const targetIds = explicitIds && explicitIds.length ? explicitIds : selectedIds;
    if (!selectedModel || !targetIds.length) return;
    if (explicitIds) setSelectedIds(explicitIds);
    const res = await adminFetch<{ cascade_objects: Array<{ verbose_name: string; label: string }> }>(
      `/models/${selectedModel.app_label}/${selectedModel.model_name}/bulk-action/`,
      { method: "POST", body: JSON.stringify({ action: "delete_selected", ids: targetIds, dry_run: true }) }
    );
    if (res.ok) {
      setCascadePreview(res.data.cascade_objects);
    } else {
      notify(formatApiError(res.data, "Unable to inspect cascade dependencies."));
    }
  };

  const handleConfirmCascadeDelete = async () => {
    if (!selectedModel || !selectedIds.length) return;
    const res = await adminFetch(
      `/models/${selectedModel.app_label}/${selectedModel.model_name}/bulk-action/`,
      { method: "POST", body: JSON.stringify({ action: "delete_selected", ids: selectedIds, dry_run: false }) }
    );
    if (res.ok) {
      setCascadePreview(null);
      setEditingRecord(null);
      setSelectedIds([]);
      notify("Selected objects deleted cleanly.");
      await Promise.all([openChangelist(selectedModel, searchQ), loadSchemaAndBell()]);
    } else {
      notify(formatApiError(res.data, "Unable to delete selected records."));
    }
  };

  const handleNamedBulkAction = async (action: string) => {
    if (!selectedModel || !selectedIds.length) return;
    const res = await adminFetch<{ updated_count?: number }>(
      `/models/${selectedModel.app_label}/${selectedModel.model_name}/bulk-action/`,
      { method: "POST", body: JSON.stringify({ action, ids: selectedIds }) }
    );
    if (res.ok) {
      setSelectedIds([]);
      notify(`Bulk action updated ${res.data.updated_count ?? 0} record(s).`);
      await Promise.all([
        openChangelist(selectedModel, searchQ, sortCol, yearFilter, monthFilter, filterValues, page),
        loadSchemaAndBell(),
      ]);
    } else {
      notify(formatApiError(res.data, "Bulk action failed."));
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
    } else {
      notify(formatApiError(res.data, "Quick Edit validation failed."));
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
    } else {
      notify(formatApiError(res.data, "Unable to batch add skills. Check category ID."));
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
    } else {
      notify(formatApiError(res.data, "Unable to issue access code."));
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
      <main className="crm-shell relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4">
        <div className="pointer-events-none fixed inset-0 overflow-hidden opacity-75">
          <div className="ambient-orb -left-24 -top-24 h-72 w-72 bg-orange-500/20" />
          <div className="ambient-orb -bottom-24 -right-24 h-80 w-80 bg-pink-500/20" />
        </div>
        <div className="fixed right-4 top-4 z-30">
          <ThemeToggle scope="admin" />
        </div>
        <GlassCard className="relative z-10 w-full max-w-[400px] space-y-4 p-6">
          <div className="text-center">
            <div className="crm-soft-core mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border">
              <ShieldCheck className="h-6 w-6 text-[var(--crm-core-accent)]" />
            </div>
            <h1 className="mt-2.5 text-xl font-bold text-[var(--text-heading)]">Portfolio CRM</h1>
            <p className="text-xs text-[var(--text-muted)]">Restricted Central Administration Console</p>
          </div>
          {loginError && <p className="rounded-lg bg-rose-500/15 p-2.5 text-xs text-[var(--accent-rose)]">{loginError}</p>}
          <form onSubmit={handleLogin} className="space-y-3">
            <GlossyInput
              label="Superuser Email or Username"
              placeholder="Enter email or username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
            <GlossyInput
              label="Password"
              type="password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <GlossyButton type="submit" className="min-h-[40px] w-full">
              Authenticate Console
            </GlossyButton>
          </form>
        </GlassCard>
      </main>
    );
  }

  const activeAppModels = selectedApp ? getModelsForApp(schema, selectedApp) : [];

  return (
    <div className="crm-shell relative min-h-screen overflow-x-clip text-[var(--text-prose)]">
      <div className="pointer-events-none fixed inset-0 overflow-hidden opacity-75">
        <div className="ambient-orb -left-24 top-10 h-80 w-80 bg-emerald-500/15" />
        <div className="ambient-orb right-0 top-1/4 h-80 w-80 bg-sky-500/15" />
        <div className="ambient-orb bottom-0 left-1/3 h-80 w-80 bg-pink-500/15" />
      </div>
      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/85 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-2.5 px-[47px] py-2.5 sm:px-[63px] lg:px-[79px]">
          <button
            type="button"
            onClick={resetToDashboard}
            className="flex items-center gap-2.5 text-left transition hover:opacity-90"
            title="Return to Portfolio CRM Overview"
          >
            <span className={`${getAppActiveClass(selectedApp)} flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-sm`}>
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <span className="font-script text-2xl font-bold text-[var(--text-heading)]">
              Portfolio <span style={{ color: getAppAccentVar(selectedApp) }}>CRM</span>
            </span>
          </button>

          <nav aria-label="CRM App Modules" className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "core" as const, label: "Core App", icon: Briefcase },
                { key: "blog" as const, label: "Blog App", icon: BookOpen },
                { key: "lms" as const, label: "LMS App", icon: GraduationCap },
              ]
            ).map((item) => {
              const Icon = item.icon;
              const isActive = selectedApp === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleSelectApp(item.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold tracking-wide transition ${
                    isActive
                      ? `${getAppActiveClass(item.key)} shadow-md`
                      : "border-[var(--border-subtle)] bg-[var(--surface-subtle)]/80 text-[var(--text-heading)] hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/12"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 font-medium text-[var(--text-heading)] transition hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/10">
              Visit Portfolio <ExternalLink className="h-3 w-3" />
            </a>
            <a href="/blog" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 font-medium text-[var(--text-heading)] transition hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/10">
              Visit Blog <ExternalLink className="h-3 w-3" />
            </a>
            <a href="/lms" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 font-medium text-[var(--text-heading)] transition hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/10">
              Visit LMS <ExternalLink className="h-3 w-3" />
            </a>
            {notifications && (
              <span className={`${getAppSoftClass(selectedApp)} inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-semibold`}>
                <Bell className="h-3.5 w-3.5" />
                Alerts: {notifications.total_unread}
              </span>
            )}
            <ThemeToggle scope="admin" />
            <button
              type="button"
              onClick={() => {
                setAdminPwError("");
                setAdminPwModalOpen(true);
              }}
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 text-xs font-semibold text-[var(--text-heading)] transition hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/10"
              title="Change My Admin Password"
            >
              <KeyRound className="h-3.5 w-3.5" style={{ color: getAppAccentVar(selectedApp) }} />
              <span className="hidden xl:inline">Password</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-rose-500/35 px-2.5 font-semibold text-[var(--accent-rose)] transition hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-rose-500/15"
              title="Log out of Portfolio CRM"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {toast && (
        <div className={`${getAppActiveClass(selectedApp)} fixed bottom-5 right-5 z-50 rounded-xl border px-4 py-2.5 text-xs font-semibold text-white shadow-2xl`}>
          {toast}
        </div>
      )}

      <div className="mx-auto grid w-full max-w-[1680px] gap-3 px-[47px] py-4 sm:px-[63px] lg:px-[79px] lg:grid-cols-12">
        <aside className="space-y-3 lg:col-span-3">
          <GlassCard className="space-y-2.5 p-3.5">
            {selectedApp ? (
              <>
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: getAppAccentVar(selectedApp) }}>
                    {getAppLabelText(selectedApp)} Sub-Menus
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleSelectApp(selectedApp)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      activeView === "dashboard"
                        ? `${getAppActiveClass(selectedApp)} shadow-sm`
                        : "text-[var(--text-muted)] hover:bg-[oklch(62.7%_0.194_149.214)]/12 hover:text-[var(--text-heading)]"
                    }`}
                  >
                    Overview
                  </button>
                </div>

                <div className="space-y-1">
                  {activeAppModels.map((m) => (
                    <button
                      key={`${m.app_label}.${m.model_name}`}
                      type="button"
                      onClick={() => void openChangelist(m)}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                        activeView === "model" &&
                        selectedModel?.model_name === m.model_name &&
                        selectedModel?.app_label === m.app_label
                          ? `${getAppActiveClass(selectedApp)} font-semibold shadow-sm`
                          : "text-[var(--text-prose)] hover:bg-[oklch(62.7%_0.194_149.214)]/14 hover:text-[var(--text-heading)]"
                      }`}
                    >
                      <span className="truncate">{m.verbose_name_plural}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          activeView === "model" &&
                          selectedModel?.model_name === m.model_name &&
                          selectedModel?.app_label === m.app_label
                            ? "bg-black/25 text-white"
                            : "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                        }`}
                      >
                        {m.count}
                      </span>
                    </button>
                  ))}

                  {selectedApp === "lms" && (
                    <button
                      type="button"
                      onClick={openGradingQueue}
                      className={`mt-1.5 flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                        activeView === "grading"
                          ? "crm-active-lms shadow-sm"
                          : "crm-soft-lms border hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/15"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Exam Grading Queue
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          activeView === "grading"
                            ? "bg-black/25 text-white"
                            : "bg-[var(--surface-card)] text-[var(--crm-lms-accent)]"
                        }`}
                      >
                        {notifications?.pending_exam_reviews ?? 0}
                      </span>
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--crm-core-accent)]">
                    Application Modules
                  </h2>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    Select Core App, Blog App, or LMS App in the navigation bar above (or below) to load its sub-menus.
                  </p>
                </div>
                <div className="space-y-1.5">
                  {(["core", "blog", "lms"] as const).map((appKey) => (
                    <button
                      key={appKey}
                      type="button"
                      onClick={() => handleSelectApp(appKey)}
                      className="crm-hover-accent flex w-full items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-left text-xs font-semibold text-[var(--text-heading)] transition"
                    >
                      <span>{getAppLabelText(appKey)}</span>
                      <span className="rounded bg-[var(--surface-card)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                        {getModelsForApp(schema, appKey).length} menus
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </GlassCard>

          <GlassCard className="p-3.5">
            <button
              type="button"
              onClick={openActivityHistory}
              className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs font-bold tracking-wide transition ${
                activeView === "history"
                  ? `${getAppActiveClass(selectedApp)} shadow-md`
                  : "crm-hover-accent border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-heading)]"
              }`}
            >
              <span className="flex items-center gap-2">
                <History className="h-4 w-4" />
                <span>Activity History</span>
              </span>
              <span className="text-[10px] opacity-85">Filter Logs →</span>
            </button>
          </GlassCard>
        </aside>

        <main className="space-y-3 lg:col-span-9">
          {activeView === "history" ? (
            <div className="space-y-3">
              <section className="crm-level-2 relative overflow-hidden rounded-3xl border p-5 shadow-xl backdrop-blur-xl">
                <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-emerald-500/14 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-sky-500/12 blur-3xl" />
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className={`${getAppSoftClass(selectedApp)} rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider`}>
                      Audit &amp; Activity Explorer
                    </span>
                    <h1 className="mt-1.5 text-xl font-extrabold text-[var(--text-heading)] sm:text-2xl">
                      Activity History
                    </h1>
                    <p className="text-xs text-[var(--text-muted)]">
                      Query database activity selectively by date range, topic, and action type without dumping full logs.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadActivityHistory(1);
                  }}
                  className="crm-level-3 relative z-10 mt-4 grid gap-3 rounded-2xl border p-4 sm:grid-cols-2 lg:grid-cols-5"
                >
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-heading)]">From Date</label>
                    <input
                      type="date"
                      value={historyDateFrom}
                      onChange={(e) => setHistoryDateFrom(e.target.value)}
                      className="glossy-field w-full rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-heading)]">To Date</label>
                    <input
                      type="date"
                      value={historyDateTo}
                      onChange={(e) => setHistoryDateTo(e.target.value)}
                      className="glossy-field w-full rounded-lg px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-heading)]">Topic / Module</label>
                    <select
                      value={historyTopic}
                      onChange={(e) => setHistoryTopic(e.target.value)}
                      className="glossy-field w-full rounded-lg px-2.5 py-1.5 text-xs"
                    >
                      <option value="all">All Topics &amp; Apps</option>
                      <option value="core">Core Portfolio App</option>
                      <option value="blog">Blog App</option>
                      <option value="lms">LMS Academy App</option>
                      {Object.entries(schema?.apps || {}).flatMap(([appKey, models]) =>
                        models.map((m) => (
                          <option key={`${appKey}.${m.model_name}`} value={`${m.app_label}.${m.model_name}`}>
                            {appKey.toUpperCase()} • {m.verbose_name_plural}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-heading)]">Action Type</label>
                    <select
                      value={historyAction}
                      onChange={(e) => setHistoryAction(e.target.value)}
                      className="glossy-field w-full rounded-lg px-2.5 py-1.5 text-xs"
                    >
                      <option value="all">All Actions</option>
                      <option value="1">Addition</option>
                      <option value="2">Change</option>
                      <option value="3">Deletion</option>
                    </select>
                  </div>
                  <div className="flex flex-col justify-end gap-1.5">
                    <GlossyButton type="submit" disabled={historyBusy} className="min-h-[34px] w-full py-1.5 text-xs">
                      {historyBusy ? "Loading..." : "Load History"}
                    </GlossyButton>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        placeholder="Optional keyword in record or summary..."
                        value={historyQ}
                        onChange={(e) => setHistoryQ(e.target.value)}
                        className="glossy-field w-full rounded-lg py-1.5 pl-8 pr-3 text-xs"
                      />
                    </div>
                    {historySearched && (
                      <GlossyButton
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setHistoryDateFrom("");
                          setHistoryDateTo("");
                          setHistoryTopic("all");
                          setHistoryAction("all");
                          setHistoryQ("");
                          setHistoryResults([]);
                          setHistoryCount(0);
                          setHistorySearched(false);
                        }}
                        className="min-h-[32px] px-3 py-1 text-xs"
                      >
                        Reset Filters
                      </GlossyButton>
                    )}
                  </div>
                </form>
              </section>

              <GlassCard className="space-y-3 p-4">
                {!historySearched ? (
                  <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                    Select a date range and topic above, then click <strong>Load History</strong> to fetch matching records on demand.
                  </p>
                ) : historyResults.length === 0 ? (
                  <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No activity logs matched the selected dates and topic filter.
                  </p>
                ) : (
                  <>
                    <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[var(--surface-subtle)] text-[var(--text-heading)]">
                          <tr>
                            <th className="p-2.5">Timestamp</th>
                            <th className="p-2.5">Action</th>
                            <th className="p-2.5">Topic / Model</th>
                            <th className="p-2.5">Record</th>
                            <th className="p-2.5">Details</th>
                            <th className="p-2.5">User</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {historyResults.map((entry) => (
                            <tr key={entry.id} className="hover:bg-[oklch(62.7%_0.194_149.214)]/10">
                              <td className="whitespace-nowrap p-2.5 font-mono text-[11px] text-[var(--text-muted)]">
                                {new Date(entry.action_time).toLocaleString()}
                              </td>
                              <td className="p-2.5">
                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    entry.action_flag === 1
                                      ? "bg-emerald-500/15 text-[var(--accent-emerald)]"
                                      : entry.action_flag === 3
                                      ? "bg-rose-500/15 text-[var(--accent-rose)]"
                                      : "bg-sky-500/15 text-[var(--accent-cyan)]"
                                  }`}
                                >
                                  {entry.action_label}
                                </span>
                              </td>
                              <td className="p-2.5 font-mono text-[11px] text-[var(--text-heading)]">{entry.model}</td>
                              <td className="p-2.5 font-semibold text-[var(--text-heading)]">{entry.object_repr}</td>
                              <td className="p-2.5 text-[var(--text-prose)]">{entry.change_message || "—"}</td>
                              <td className="p-2.5 text-[var(--text-muted)]">{entry.user || "System"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                      <span>
                        Showing {historyResults.length} of {historyCount} filtered logs (Page {historyPage} of{" "}
                        {Math.max(1, Math.ceil(historyCount / 25))})
                      </span>
                      <div className="flex gap-2">
                        <GlossyButton
                          variant="secondary"
                          disabled={historyPage <= 1 || historyBusy}
                          onClick={() => void loadActivityHistory(historyPage - 1)}
                          className="min-h-[34px] px-3 py-1 text-xs"
                        >
                          Previous
                        </GlossyButton>
                        <GlossyButton
                          variant="secondary"
                          disabled={historyPage * 25 >= historyCount || historyBusy}
                          onClick={() => void loadActivityHistory(historyPage + 1)}
                          className="min-h-[34px] px-3 py-1 text-xs"
                        >
                          Next
                        </GlossyButton>
                      </div>
                    </div>
                  </>
                )}
              </GlassCard>
            </div>
          ) : activeView === "grading" ? (
            <AdminGradingQueue
              apiBase={apiBase}
              onGraded={(msg) => {
                notify(msg);
                void loadSchemaAndBell(false);
              }}
            />
          ) : activeView === "dashboard" && selectedApp ? (
            <div className="space-y-3">
              <section className="crm-level-2 relative overflow-hidden rounded-3xl border p-5 shadow-xl backdrop-blur-xl">
                <div
                  className={`pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full blur-3xl ${
                    selectedApp === "lms"
                      ? "bg-emerald-500/15"
                      : selectedApp === "blog"
                      ? "bg-pink-500/15"
                      : "bg-orange-500/15"
                  }`}
                />
                <div
                  className={`pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full blur-3xl ${
                    selectedApp === "lms"
                      ? "bg-teal-500/12"
                      : selectedApp === "blog"
                      ? "bg-indigo-500/12"
                      : "bg-pink-500/12"
                  }`}
                />

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className={`${getAppSoftClass(selectedApp)} rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider`}>
                      Active Workspace
                    </span>
                    <h1 className="mt-1.5 text-xl font-extrabold text-[var(--text-heading)] sm:text-2xl">{getAppLabelText(selectedApp)}</h1>
                    <p className="text-xs text-[var(--text-muted)]">
                      {selectedApp === "core" && "Manage portfolio sections, services, bookings, client reviews, and user accounts."}
                      {selectedApp === "blog" && "Manage blog posts, categories, tags, paragraph-level media, comments, and SEO settings."}
                      {selectedApp === "lms" && "Manage courses, modules, quizzes, written exams, promo/access codes, enrollments, and reviews."}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedApp === "core" && (
                      <GlossyButton variant="primary" onClick={() => void openSingletonSettings("core", "coresitesettings")}>
                        Core Site Settings
                      </GlossyButton>
                    )}
                    {selectedApp === "blog" && (
                      <GlossyButton
                        variant="secondary"
                        onClick={() => void openSingletonSettings("blog", "blogsitesettings")}
                        className="crm-active-blog border-0"
                      >
                        Blog Site Settings
                      </GlossyButton>
                    )}
                    {selectedApp === "lms" && (
                      <>
                        <GlossyButton variant="secondary" onClick={() => void openSingletonSettings("lms", "lmssitesettings")} className="crm-hover-accent">
                          LMS Site Settings
                        </GlossyButton>
                        <GlossyButton variant="emerald" onClick={openGradingQueue} className="crm-active-lms">
                          Exam Grading ({notifications?.pending_exam_reviews ?? 0})
                        </GlossyButton>
                      </>
                    )}
                  </div>
                </div>

                {selectedApp === "core" && notifications && (
                  <div className="crm-level-3 relative z-10 mt-4 grid gap-2.5 rounded-2xl border p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Visitors Today / Total</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--crm-core-accent)]">
                        {notifications.visitors_today ?? 0} / {notifications.total_visitors ?? 0}
                      </p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Registered Users</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--text-heading)]">{notifications.total_users ?? 0}</p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Unread Bookings / Conflicts</p>
                      <p className={`mt-1 text-2xl font-extrabold ${notifications.booking_conflicts > 0 ? "text-[var(--accent-rose)]" : "text-[var(--accent-emerald)]"}`}>
                        {notifications.unread_bookings} / {notifications.booking_conflicts}
                      </p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Unread Contacts / Reviews</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--accent-indigo)]">
                        {notifications.unread_contacts} / {notifications.unread_reviews}
                      </p>
                    </div>
                  </div>
                )}

                {selectedApp === "blog" && notifications && (
                  <div className="crm-level-3 relative z-10 mt-4 grid gap-2.5 rounded-2xl border p-3 sm:grid-cols-3">
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Published Blog Posts</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--crm-blog-accent)]">{notifications.published_blog_posts ?? 0}</p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Blog Views Today / Total</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--text-heading)]">
                        {notifications.blog_views_today ?? 0} / {notifications.total_blog_views ?? 0}
                      </p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Total Blog Comments</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--accent-emerald)]">{notifications.total_blog_comments ?? 0}</p>
                    </div>
                  </div>
                )}

                {selectedApp === "lms" && notifications && (
                  <div className="crm-level-3 relative z-10 mt-4 grid gap-2.5 rounded-2xl border p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Courses</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--crm-lms-accent)]">{getModelCount("lms", "course")}</p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Enrollments</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--text-heading)]">{getModelCount("lms", "enrollment")}</p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Pending Exam Reviews</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--accent-indigo)]">{notifications.pending_exam_reviews ?? 0}</p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Access & Promo Codes</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--accent-cyan)]">
                        {getModelCount("lms", "accesscode")} / {getModelCount("lms", "promocode")}
                      </p>
                    </div>
                  </div>
                )}
              </section>

              <GlassCard className="space-y-3 p-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {getAppLabelText(selectedApp)} Directory
                </h2>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {activeAppModels.map((m) => (
                    <button
                      key={`card-${m.app_label}.${m.model_name}`}
                      type="button"
                      onClick={() => void openChangelist(m)}
                      className="crm-hover-accent flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-left transition"
                    >
                      <div>
                        <p className="text-sm font-semibold capitalize text-[var(--text-heading)]">{m.verbose_name_plural}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{m.is_singleton ? "Singleton Config" : "Collection"}</p>
                      </div>
                      <span className={`${getAppSoftClass(selectedApp)} rounded-lg border px-2 py-0.5 text-xs font-bold`}>
                        {m.count}
                      </span>
                    </button>
                  ))}
                </div>
              </GlassCard>

              {selectedApp === "core" && (
                <GlassCard className="space-y-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-heading)]">
                    <Layers className="h-4 w-4 text-[var(--crm-core-accent)]" /> Quick Skill Batch Adder
                  </h2>
                  <form onSubmit={handleSkillBatchAdd} className="grid gap-2.5 sm:grid-cols-3">
                    <GlossyInput label="Skill Category ID" placeholder="e.g., 1" value={batchCategory} onChange={(e) => setBatchCategory(e.target.value)} required />
                    <GlossyInput label="Comma-Separated Skills" placeholder="NumPy, Pandas, SciPy" value={batchCsv} onChange={(e) => setBatchCsv(e.target.value)} required />
                    <div className="flex items-end">
                      <GlossyButton type="submit" className="w-full">
                        Add Skills
                      </GlossyButton>
                    </div>
                  </form>
                </GlassCard>
              )}

              {selectedApp === "lms" && (
                <GlassCard className="space-y-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-heading)]">
                    <KeyRound className="h-4 w-4 text-[var(--accent-emerald)]" /> LMS Access Code Generator
                  </h2>
                  <form onSubmit={handleIssueAccessCode} className="grid gap-2.5 sm:grid-cols-3">
                    <GlossyInput label="Raw Unlock Code" placeholder="ACCESS-USER-2026" value={accessRawCode} onChange={(e) => setAccessRawCode(e.target.value)} required />
                    <GlossyInput label="Course ID (Optional; blank = All Paid)" placeholder="Optional course ID" value={accessCourseId} onChange={(e) => setAccessCourseId(e.target.value)} />
                    <div className="flex items-end">
                      <GlossyButton variant="emerald" type="submit" className="w-full">Issue Hashed Access Code</GlossyButton>
                    </div>
                  </form>
                </GlassCard>
              )}
            </div>
          ) : activeView === "dashboard" || !selectedModel ? (
            <div className="space-y-3">
              {notifications && (
                <section className="crm-level-2 relative overflow-hidden rounded-3xl border p-5 shadow-xl backdrop-blur-xl">
                  <div className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-pink-500/15 blur-3xl" />
                  <div className="pointer-events-none absolute -bottom-24 left-1/3 h-60 w-60 rounded-full bg-emerald-500/12 blur-3xl" />
                  <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="crm-soft-core rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                        Executive Control Center
                      </span>
                      <h1 className="mt-1 text-xl font-extrabold text-[var(--text-heading)] sm:text-2xl">
                        Unified Portfolio, Blog &amp; LMS Overview
                      </h1>
                    </div>
                  </div>
                  <div className="crm-level-3 relative z-10 mt-3.5 grid gap-2.5 rounded-2xl border p-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Visitors Today / Total</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--crm-core-accent)]">
                        {notifications.visitors_today ?? 0} / {notifications.total_visitors ?? 0}
                      </p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Registered Users</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--text-heading)]">{notifications.total_users ?? 0}</p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Booking Conflicts</p>
                      <p className={`mt-1 text-2xl font-extrabold ${notifications.booking_conflicts > 0 ? "text-[var(--accent-rose)]" : "text-[var(--accent-emerald)]"}`}>
                        {notifications.booking_conflicts}
                      </p>
                    </div>
                    <div className="crm-hover-accent rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 transition">
                      <p className="text-[11px] uppercase text-[var(--text-muted)]">Pending Exam Reviews</p>
                      <p className="mt-1 text-2xl font-extrabold text-[var(--crm-blog-accent)]">{notifications.pending_exam_reviews ?? 0}</p>
                    </div>
                  </div>
                </section>
              )}

              {/* Short Executive View Across All Three Apps */}
              <div className="grid gap-2.5 lg:grid-cols-3">
                <GlassCard className="flex flex-col justify-between space-y-3 p-4 hover:border-[oklch(62.7%_0.194_149.214)]">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--text-heading)]">
                        <Briefcase className="h-4 w-4 text-[var(--crm-core-accent)]" /> Core App Summary
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectApp("core")}
                        className="crm-soft-core rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold transition hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)] hover:text-white"
                      >
                        Manage
                      </button>
                    </div>
                    <div className="crm-level-3 grid grid-cols-2 gap-2 rounded-2xl border p-2.5 text-xs">
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Projects</p>
                        <p className="text-base font-bold text-[var(--text-heading)]">{getModelCount("core", "project")}</p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Unread Contacts</p>
                        <p className="text-base font-bold text-[var(--crm-core-accent)]">{notifications?.unread_contacts ?? 0}</p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Unread Bookings</p>
                        <p className="text-base font-bold text-[var(--accent-emerald)]">{notifications?.unread_bookings ?? 0}</p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Unread Reviews</p>
                        <p className="text-base font-bold text-[var(--accent-pink)]">{notifications?.unread_reviews ?? 0}</p>
                      </div>
                    </div>
                  </div>
                  <GlossyButton variant="primary" onClick={() => void openSingletonSettings("core", "coresitesettings")} className="w-full text-xs">
                    Core Site Settings
                  </GlossyButton>
                </GlassCard>

                <GlassCard className="flex flex-col justify-between space-y-3 p-4 hover:border-[oklch(62.7%_0.194_149.214)]">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--text-heading)]">
                        <BookOpen className="h-4 w-4 text-[var(--crm-blog-accent)]" /> Blog App Summary
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectApp("blog")}
                        className="crm-soft-blog rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold transition hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)] hover:text-white"
                      >
                        Manage
                      </button>
                    </div>
                    <div className="crm-level-3 grid grid-cols-2 gap-2 rounded-2xl border p-2.5 text-xs">
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Published Posts</p>
                        <p className="text-base font-bold text-[var(--text-heading)]">{notifications?.published_blog_posts ?? 0}</p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Views Today / Total</p>
                        <p className="mt-0.5 text-base font-bold text-[var(--crm-blog-accent)]">
                          {notifications?.blog_views_today ?? 0} / {notifications?.total_blog_views ?? 0}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Comments</p>
                        <p className="text-base font-bold text-[var(--accent-emerald)]">{notifications?.total_blog_comments ?? 0}</p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Categories</p>
                        <p className="text-base font-bold text-[var(--text-heading)]">{getModelCount("blog", "blogcategory")}</p>
                      </div>
                    </div>
                  </div>
                  <GlossyButton variant="secondary" onClick={() => void openSingletonSettings("blog", "blogsitesettings")} className="crm-active-blog w-full border-0 text-xs">
                    Blog Site Settings
                  </GlossyButton>
                </GlassCard>

                <GlassCard className="flex flex-col justify-between space-y-3 p-4 hover:border-[oklch(62.7%_0.194_149.214)]">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--text-heading)]">
                        <GraduationCap className="h-4 w-4 text-[var(--crm-lms-accent)]" /> LMS App Summary
                      </span>
                      <button
                        type="button"
                        onClick={() => handleSelectApp("lms")}
                        className="crm-soft-lms rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold transition hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)] hover:text-white"
                      >
                        Manage
                      </button>
                    </div>
                    <div className="crm-level-3 grid grid-cols-2 gap-2 rounded-2xl border p-2.5 text-xs">
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Courses</p>
                        <p className="text-base font-bold text-[var(--text-heading)]">{getModelCount("lms", "course")}</p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Enrollments</p>
                        <p className="text-base font-bold text-[var(--crm-lms-accent)]">{getModelCount("lms", "enrollment")}</p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Pending Grading</p>
                        <p className="text-base font-bold text-[var(--accent-indigo)]">{notifications?.pending_exam_reviews ?? 0}</p>
                      </div>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2">
                        <p className="text-[10px] text-[var(--text-muted)]">Access Codes</p>
                        <p className="text-base font-bold text-[var(--accent-cyan)]">{getModelCount("lms", "accesscode")}</p>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <GlossyButton variant="secondary" onClick={() => void openSingletonSettings("lms", "lmssitesettings")} className="crm-hover-accent text-xs">
                      LMS Settings
                    </GlossyButton>
                    <GlossyButton variant="emerald" onClick={openGradingQueue} className="crm-active-lms text-xs">
                      Grading Queue
                    </GlossyButton>
                  </div>
                </GlassCard>
              </div>

              <div className="grid gap-2.5 md:grid-cols-2">
                <GlassCard className="space-y-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-heading)]">
                    <Layers className="h-4 w-4 text-[var(--crm-core-accent)]" /> Quick Skill Batch Adder
                  </h2>
                  <form onSubmit={handleSkillBatchAdd} className="space-y-2.5">
                    <GlossyInput label="Skill Category ID" placeholder="e.g., 1" value={batchCategory} onChange={(e) => setBatchCategory(e.target.value)} required />
                    <GlossyInput label="Comma-Separated Skills" placeholder="NumPy, Pandas, SciPy" value={batchCsv} onChange={(e) => setBatchCsv(e.target.value)} required />
                    <GlossyButton type="submit" className="w-full">
                      Add Skills
                    </GlossyButton>
                  </form>
                </GlassCard>

                <GlassCard className="space-y-2.5">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--text-heading)]">
                    <KeyRound className="h-4 w-4 text-[var(--accent-emerald)]" /> LMS Access Code Generator
                  </h2>
                  <form onSubmit={handleIssueAccessCode} className="space-y-2.5">
                    <GlossyInput label="Raw Unlock Code" placeholder="ACCESS-USER-2026" value={accessRawCode} onChange={(e) => setAccessRawCode(e.target.value)} required />
                    <GlossyInput label="Course ID (Optional; blank = All Paid)" placeholder="Optional course ID" value={accessCourseId} onChange={(e) => setAccessCourseId(e.target.value)} />
                    <GlossyButton variant="emerald" type="submit" className="w-full">Issue Hashed Access Code</GlossyButton>
                  </form>
                </GlassCard>
              </div>
            </div>
          ) : (
            <GlassCard className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl font-bold capitalize text-[var(--text-heading)]">{selectedModel.verbose_name_plural}</h1>
                  <p className="text-xs text-[var(--text-muted)]">{selectedModel.app_label}.{selectedModel.model_name}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!selectedModel.is_singleton && (
                    <button
                      type="button"
                      onClick={() => void openEditor()}
                      className={`${getAppActiveClass(selectedApp)} inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold shadow-sm transition hover:brightness-110`}
                    >
                      <Plus className="h-3.5 w-3.5" /> Add {selectedModel.verbose_name}
                    </button>
                  )}
                  {selectedModel.list_editable.length > 0 && (
                    <button
                      type="button"
                      onClick={() => (quickEditMode ? void handleQuickEditSave() : setQuickEditMode(true))}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        quickEditMode
                          ? `${getAppActiveClass(selectedApp)} shadow-sm`
                          : "crm-hover-accent border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-heading)]"
                      }`}
                    >
                      {quickEditMode ? "Save Quick Edits" : "Quick Edit"}
                    </button>
                  )}
                  <a
                    href={`${apiBase}/models/${selectedModel.app_label}/${selectedModel.model_name}/?export=csv`}
                    className="crm-hover-accent inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--text-heading)] transition"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </a>
                  <a
                    href={`${apiBase}/models/${selectedModel.app_label}/${selectedModel.model_name}/?export=json`}
                    className="crm-hover-accent inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3 text-xs font-semibold text-[var(--text-heading)] transition"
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
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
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
                      placeholder="Year"
                      className="glossy-field w-20 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={monthFilter}
                      onChange={(e) => setMonthFilter(e.target.value)}
                      placeholder="Month"
                      className="glossy-field w-20 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <input
                      value={dayFilter}
                      onChange={(e) => setDayFilter(e.target.value)}
                      placeholder="Day"
                      className="glossy-field w-16 rounded-lg px-2.5 py-1.5 text-xs"
                    />
                    <GlossyButton
                      variant="secondary"
                      onClick={() =>
                        void openChangelist(selectedModel, searchQ, sortCol, yearFilter, monthFilter, filterValues, 1, dayFilter)
                      }
                      className="min-h-[34px] px-3 py-1 text-xs"
                    >
                      Filter Date
                    </GlossyButton>
                  </div>
                )}

                {selectedIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedModel.model_name === "review" && (
                      <>
                        <GlossyButton variant="emerald" onClick={() => void handleNamedBulkAction("approve_selected_reviews")} className="px-3 py-1.5 text-xs">
                          Approve ({selectedIds.length})
                        </GlossyButton>
                        <GlossyButton variant="secondary" onClick={() => void handleNamedBulkAction("hide_selected_reviews")} className="px-3 py-1.5 text-xs">
                          Hide
                        </GlossyButton>
                      </>
                    )}
                    {selectedModel.model_name === "blogpost" && (
                      <>
                        <GlossyButton variant="emerald" onClick={() => void handleNamedBulkAction("publish_selected_posts")} className="px-3 py-1.5 text-xs">
                          Publish ({selectedIds.length})
                        </GlossyButton>
                        <GlossyButton variant="secondary" onClick={() => void handleNamedBulkAction("archive_selected_posts")} className="px-3 py-1.5 text-xs">
                          Archive
                        </GlossyButton>
                      </>
                    )}
                    <GlossyButton variant="danger" onClick={() => void handleBulkDeletePreview()}>
                      <Trash2 className="h-4 w-4" /> Delete ({selectedIds.length})
                    </GlossyButton>
                  </div>
                )}
              </div>

              {(selectedModel.filter_specs || []).length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5 text-xs">
                  <span className="font-semibold uppercase tracking-wider text-[var(--text-muted)]">Filters:</span>
                  {(selectedModel.filter_specs || []).map((spec) => (
                    <select
                      key={spec.name}
                      value={filterValues[spec.name] || ""}
                      onChange={(e) => {
                        const next = { ...filterValues, [spec.name]: e.target.value };
                        setFilterValues(next);
                        void openChangelist(selectedModel, searchQ, sortCol, yearFilter, monthFilter, next, 1, dayFilter);
                      }}
                      className="glossy-field rounded-lg px-2.5 py-1.5 text-xs"
                    >
                      <option value="">All {spec.label}</option>
                      {spec.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  ))}
                  {Object.values(filterValues).some((v) => v !== "") && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterValues({});
                        void openChangelist(selectedModel, searchQ, sortCol, yearFilter, monthFilter, {}, 1, dayFilter);
                      }}
                      className="text-[var(--crm-core-accent)] hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--surface-subtle)] text-[var(--text-heading)]">
                    <tr>
                      <th className="p-2.5">Select</th>
                      <th className="p-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextOrder = sortCol === "id" ? "-id" : "id";
                            setSortCol(nextOrder);
                            void openChangelist(selectedModel, searchQ, nextOrder, yearFilter, monthFilter, filterValues, 1, dayFilter);
                          }}
                          className="hover:text-[var(--crm-hover)]"
                        >
                          Record {sortCol === "id" ? "↑" : sortCol === "-id" ? "↓" : ""}
                        </button>
                      </th>
                      {!quickEditMode &&
                        (selectedModel.list_display || [])
                          .filter((col) => col !== "__str__" && selectedModel.fields.some((f) => f.name === col))
                          .slice(0, 3)
                          .map((col) => (
                            <th key={col} className="p-2.5 uppercase">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextOrder = sortCol === col ? `-${col}` : col;
                                  setSortCol(nextOrder);
                                  void openChangelist(selectedModel, searchQ, nextOrder, yearFilter, monthFilter, filterValues, 1, dayFilter);
                                }}
                                className="hover:text-[var(--accent-orange)]"
                              >
                                {col.replace(/_/g, " ")} {sortCol === col ? "↑" : sortCol === `-${col}` ? "↓" : ""}
                              </button>
                            </th>
                          ))}
                      {quickEditMode &&
                        selectedModel.list_editable.map((col) => (
                          <th key={col} className="p-2.5 uppercase">{col}</th>
                        ))}
                      {selectedModel.model_name === "promocode" && <th className="p-2.5">Fee & Discount</th>}
                      {selectedModel.model_name === "servicebooking" && <th className="p-2.5">Conflict & Actions</th>}
                      <th className="p-2.5 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {rows.map((r, rowIdx) => {
                      const pk = Number(r.id);
                      const checked = selectedIds.includes(pk);
                      return (
                        <tr
                          key={pk}
                          className={`transition ${
                            checked
                              ? getAppSoftClass(selectedApp)
                              : "hover:bg-[oklch(62.7%_0.194_149.214)]/10"
                          }`}
                        >
                          <td className="p-2.5">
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
                          <td className="p-2.5 font-medium text-[var(--text-heading)]">{String(r.__str__ || `#${pk}`)}</td>
                          {!quickEditMode &&
                            (selectedModel.list_display || [])
                              .filter((col) => col !== "__str__" && selectedModel.fields.some((f) => f.name === col))
                              .slice(0, 3)
                              .map((col) => {
                                const cval = r[col];
                                const rendered =
                                  cval && typeof cval === "object" && "label" in cval
                                    ? String((cval as { label: string }).label)
                                    : typeof cval === "boolean"
                                    ? cval
                                      ? "Yes"
                                      : "No"
                                    : String(cval ?? "-");
                                return (
                                  <td key={col} className="max-w-[180px] truncate p-2.5 text-[var(--text-prose)]">
                                    {rendered}
                                  </td>
                                );
                              })}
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
                            <td className="p-2.5 text-[var(--accent-emerald)]">
                              Code: {String(r.code)} • {String(r.discount_percentage)}% off
                              {r.final_fee_display ? ` • Fee: ${String(r.course_fee_display || "")} -> ${String(r.final_fee_display)}` : ""}
                            </td>
                          )}
                          {selectedModel.model_name === "servicebooking" && (
                            <td className="flex flex-wrap items-center gap-1.5 p-2.5">
                              {Number(r.conflict_count || 0) > 0 ? (
                                <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-rose)]">
                                  Conflict ({String(r.conflict_count)})
                                </span>
                              ) : (
                                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] text-[var(--accent-emerald)]">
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
                          <td className="p-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => void openEditor(pk)}
                              className="rounded-lg border border-[var(--border-subtle)] px-3 py-1 font-medium text-[var(--text-heading)] transition hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)] hover:text-white"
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

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span>
                  Showing {rows.length} of {totalCount} records (Page {page} of {Math.max(1, Math.ceil(totalCount / pageSize))})
                </span>
                <div className="flex gap-2">
                  <GlossyButton
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() =>
                      void openChangelist(selectedModel, searchQ, sortCol, yearFilter, monthFilter, filterValues, page - 1, dayFilter)
                    }
                    className="min-h-[34px] px-3 py-1 text-xs"
                  >
                    Previous
                  </GlossyButton>
                  <GlossyButton
                    variant="secondary"
                    disabled={page * pageSize >= totalCount}
                    onClick={() =>
                      void openChangelist(selectedModel, searchQ, sortCol, yearFilter, monthFilter, filterValues, page + 1, dayFilter)
                    }
                    className="min-h-[34px] px-3 py-1 text-xs"
                  >
                    Next
                  </GlossyButton>
                </div>
              </div>
            </GlassCard>
          )}
        </main>
      </div>

      {/* Add / Change Form Modal (Dedicated Blog Post Studio + Generic Inline Editor) */}
      <BottomSheetModal
        open={Boolean(editingRecord)}
        onClose={() => setEditingRecord(null)}
        title={
          selectedModel?.model_name === "blogpost"
            ? editingRecord?.id
              ? "Blog Post Studio — Edit Post"
              : "Blog Post Studio — Write New Post"
            : editingRecord?.id
            ? `Edit ${selectedModel?.verbose_name}`
            : `Add ${selectedModel?.verbose_name}`
        }
        maxWidth={selectedModel?.model_name === "blogpost" ? "max-w-6xl" : "max-w-3xl"}
      >
        {selectedModel && editingRecord && (
          <div className="space-y-3">
            {(Boolean(editingRecord.id) || selectedModel.model_name !== "blogpost") && (
              <div className="flex flex-wrap gap-2 border-b border-[var(--border-subtle)] pb-2 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setEditorTab("form")}
                  className={`rounded-lg border px-3 py-1.5 transition ${
                    editorTab === "form"
                      ? `${getAppActiveClass(selectedApp)} shadow-sm`
                      : "border-transparent text-[var(--text-muted)] hover:bg-[oklch(62.7%_0.194_149.214)]/12 hover:text-[var(--text-heading)]"
                  }`}
                >
                  {selectedModel.model_name === "blogpost"
                    ? "Blog Studio"
                    : `Fields & Inlines (${selectedModel.inlines?.length ?? 0})`}
                </button>
                {Boolean(editingRecord.id) && (
                  <button
                    type="button"
                    onClick={() => setEditorTab("history")}
                    className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 transition ${
                      editorTab === "history"
                        ? `${getAppActiveClass(selectedApp)} shadow-sm`
                        : "border-transparent text-[var(--text-muted)] hover:bg-[oklch(62.7%_0.194_149.214)]/12 hover:text-[var(--text-heading)]"
                    }`}
                  >
                    <History className="h-3.5 w-3.5" /> History
                  </button>
                )}
              </div>
            )}

            {editorTab === "history" ? (
              <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                {((editingRecord._history as Array<{ id: number; action_time: string; user: string; change_message: string }>) || [])
                  .length === 0 ? (
                  <p className="text-[var(--text-muted)]">No history entries recorded yet.</p>
                ) : (
                  (editingRecord._history as Array<{ id: number; action_time: string; user: string; change_message: string }>).map(
                    (h) => (
                      <div key={h.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-2.5">
                        <p className="font-semibold text-[var(--accent-orange)]">{h.user} • {new Date(h.action_time).toLocaleString()}</p>
                        <p className="text-[var(--text-prose)]">{h.change_message}</p>
                      </div>
                    )
                  )
                )}
              </div>
            ) : selectedModel.model_name === "blogpost" ? (
              <BlogPostStudio
                editingRecord={editingRecord}
                formValues={formValues}
                setFormValues={setFormValues}
                inlinesState={inlinesState}
                setInlinesState={setInlinesState}
                pendingFiles={pendingFiles}
                setPendingFiles={setPendingFiles}
                pendingInlineFiles={pendingInlineFiles}
                setPendingInlineFiles={setPendingInlineFiles}
                categoryOptions={fkOptions["blog/blogcategory"] || []}
                tagOptions={fkOptions["blog/blogtag"] || []}
                authorOptions={fkOptions["core/user"] || []}
                onQuickCreateCategory={(name) => quickCreateBlogOption("blog/blogcategory", name)}
                onQuickCreateTag={(name) => quickCreateBlogOption("blog/blogtag", name)}
                onSubmitPost={(statusOverride) => saveRecordPayload(statusOverride)}
                onCancel={() => setEditingRecord(null)}
                onDelete={
                  editingRecord.id
                    ? () => void handleBulkDeletePreview([Number(editingRecord.id)])
                    : undefined
                }
                saving={savingRecord}
              />
            ) : (
              <form onSubmit={handleSaveRecord} className="space-y-2.5">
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
                      <div key={field.name} className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50 p-2.5 text-xs">
                        <span className="block font-medium text-[var(--text-muted)]">{field.label}</span>
                        {currentUrl && field.type === "image" && (
                          <img src={currentUrl} alt={field.label} className="h-20 w-20 rounded-lg object-cover" />
                        )}
                        {currentUrl && field.type === "file" && (
                          <a href={currentUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--accent-orange)] underline">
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
                          className="block w-full text-xs text-[var(--text-prose)]"
                        />
                      </div>
                    );
                  }

                  if (field.type === "many_to_many" && field.related_target) {
                    const opts = fkOptions[field.related_target] || [];
                    const selectedM2mIds: number[] = Array.isArray(rawVal)
                      ? rawVal.map((item) =>
                          typeof item === "object" && item !== null && "id" in item ? Number((item as { id: number }).id) : Number(item)
                        )
                      : [];
                    const m2mFilter = (m2mSearch[field.name] || "").toLowerCase();
                    const filteredOpts = opts.filter((o) => o.label.toLowerCase().includes(m2mFilter));
                    return (
                      <div key={field.name} className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)]/50 p-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium text-[var(--text-muted)]">
                            {field.label} ({selectedM2mIds.length} selected)
                          </span>
                          <input
                            type="text"
                            value={m2mSearch[field.name] || ""}
                            onChange={(e) => setM2mSearch({ ...m2mSearch, [field.name]: e.target.value })}
                            placeholder={`Filter ${field.label}...`}
                            className="glossy-field w-44 rounded-lg px-2 py-1 text-xs"
                          />
                        </div>
                        <div className="grid max-h-36 gap-1.5 overflow-y-auto sm:grid-cols-2">
                          {filteredOpts.map((opt) => {
                            const isChecked = selectedM2mIds.includes(opt.id);
                            return (
                              <label
                                key={opt.id}
                                className={`flex items-center gap-2 rounded-md border px-2 py-1 text-[var(--text-prose)] transition ${
                                  isChecked
                                    ? getAppActiveClass(selectedApp)
                                    : "border-transparent hover:border-[oklch(62.7%_0.194_149.214)] hover:bg-[oklch(62.7%_0.194_149.214)]/12"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) => {
                                    const nextIds = e.target.checked
                                      ? [...selectedM2mIds, opt.id]
                                      : selectedM2mIds.filter((id) => id !== opt.id);
                                    setFormValues({ ...formValues, [field.name]: nextIds });
                                  }}
                                />
                                <span className="truncate">{opt.label}</span>
                              </label>
                            );
                          })}
                        </div>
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
                      <label key={field.name} className="flex items-center gap-2 text-sm text-[var(--text-prose)]">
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
                        placeholder={field.help_text || `Enter ${field.label.toLowerCase()}...`}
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
                      placeholder={field.help_text || `Enter ${field.label.toLowerCase()}`}
                      value={strVal}
                      onChange={(e) => setFormValues({ ...formValues, [field.name]: e.target.value })}
                    />
                  );
                })}

                {/* Nested Inline Editors (PromoCode + Fee Preview, Modules, Images, Options, Navbar) */}
                {(selectedModel.inlines || []).map((inl) => {
                  const currentRows = inlinesState[inl.model_name] || [];
                  return (
                    <div key={inl.model_name} className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold uppercase text-[var(--accent-orange)]">{inl.verbose_name_plural}</h3>
                        <button
                          type="button"
                          onClick={() => {
                            const rowDefaults: Record<string, unknown> = {};
                            for (const inf of inl.fields) {
                              if (!inf.read_only && inf.choices && inf.choices.length > 0) {
                                rowDefaults[inf.name] = inf.choices[0].value;
                              }
                            }
                            setInlinesState({
                              ...inlinesState,
                              [inl.model_name]: [...currentRows, rowDefaults],
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-heading)] hover:border-orange-500"
                        >
                          <Plus className="h-3 w-3" /> Add Row
                        </button>
                      </div>

                      {currentRows.map((row, idx) => {
                        const preview =
                          inl.model_name === "promocode" ? computePromoPreview(row.discount_percentage) : null;
                        return (
                          <div key={idx} className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[var(--text-prose)]">
                                Row #{idx + 1} {preview && <span className="ml-2 text-[var(--accent-emerald)]">({preview})</span>}
                              </span>
                              <label className="inline-flex items-center gap-1 text-[var(--accent-rose)]">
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
                                if (inf.read_only) return null;
                                const rval = row[inf.name];
                                if (inf.type === "image" || inf.type === "file") {
                                  const fileKey = `__inline_${inl.model_name}_${idx}_${inf.name}`;
                                  const currentFileUrl = typeof rval === "string" ? rval : null;
                                  return (
                                    <div key={inf.name} className="space-y-1 rounded-lg border border-[var(--border-subtle)] p-2 sm:col-span-2">
                                      <span className="block text-[11px] font-medium text-[var(--text-muted)]">{inf.label}</span>
                                      {currentFileUrl && inf.type === "image" && (
                                        <img src={currentFileUrl} alt={inf.label} className="h-14 w-14 rounded object-cover" />
                                      )}
                                      {currentFileUrl && inf.type === "file" && (
                                        <a href={currentFileUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--accent-orange)] underline">
                                          Current File
                                        </a>
                                      )}
                                      <input
                                        type="file"
                                        accept={inf.type === "image" ? "image/*" : undefined}
                                        onChange={(e) => {
                                          const f = e.target.files?.[0];
                                          if (f) {
                                            setPendingInlineFiles({ ...pendingInlineFiles, [fileKey]: f });
                                          }
                                        }}
                                        className="block w-full text-[11px] text-[var(--text-prose)]"
                                      />
                                    </div>
                                  );
                                }
                                if (inf.type === "foreign_key" && inf.related_target) {
                                  const inlineOpts = fkOptions[inf.related_target] || [];
                                  const fkStr =
                                    rval && typeof rval === "object" && "id" in rval
                                      ? String((rval as { id: number }).id)
                                      : String(rval ?? "");
                                  return (
                                    <GlossySelect
                                      key={inf.name}
                                      label={inf.label}
                                      value={fkStr}
                                      onChange={(e) => {
                                        const copy = [...currentRows];
                                        copy[idx] = { ...row, [inf.name]: e.target.value };
                                        setInlinesState({ ...inlinesState, [inl.model_name]: copy });
                                      }}
                                    >
                                      <option value="">-- Select {inf.label} --</option>
                                      {inlineOpts.map((opt) => (
                                        <option key={opt.id} value={String(opt.id)}>{opt.label}</option>
                                      ))}
                                    </GlossySelect>
                                  );
                                }
                                if (inf.choices) {
                                  return (
                                    <GlossySelect
                                      key={inf.name}
                                      label={inf.label}
                                      value={String(rval ?? "")}
                                      onChange={(e) => {
                                        const copy = [...currentRows];
                                        copy[idx] = { ...row, [inf.name]: e.target.value };
                                        setInlinesState({ ...inlinesState, [inl.model_name]: copy });
                                      }}
                                    >
                                      {inf.choices.map((ch) => (
                                        <option key={ch.value} value={ch.value}>{ch.label}</option>
                                      ))}
                                    </GlossySelect>
                                  );
                                }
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
                                ) : inf.type === "text" || inf.type === "json" ? (
                                  <div key={inf.name} className="sm:col-span-2">
                                    <GlossyTextarea
                                      label={inf.label}
                                      rows={2}
                                      value={typeof rval === "object" && rval !== null ? JSON.stringify(rval) : String(rval ?? "")}
                                      onChange={(e) => {
                                        const copy = [...currentRows];
                                        copy[idx] = { ...row, [inf.name]: e.target.value };
                                        setInlinesState({ ...inlinesState, [inl.model_name]: copy });
                                      }}
                                    />
                                  </div>
                                ) : (
                                  <GlossyInput
                                    key={inf.name}
                                    label={inf.label}
                                    placeholder={`Enter ${inf.label.toLowerCase()}`}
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
                  <div className="space-y-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <GlossyInput
                        label="New User Password"
                        type="password"
                        placeholder="Enter new password"
                        value={newUserPassword}
                        onChange={(e) => setNewUserPassword(e.target.value)}
                      />
                      <GlossyInput
                        label="Confirm New Password"
                        type="password"
                        placeholder="Confirm new password"
                        value={confirmUserPassword}
                        onChange={(e) => setConfirmUserPassword(e.target.value)}
                      />
                    </div>
                    <GlossyButton type="button" variant="secondary" onClick={handleSetUserPassword}>
                      Set Password
                    </GlossyButton>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <GlossyButton type="submit" className="flex-1">Save Record</GlossyButton>
                  {!selectedModel.is_singleton && Boolean(editingRecord.id) && (
                    <GlossyButton
                      type="button"
                      variant="danger"
                      onClick={() => void handleBulkDeletePreview([Number(editingRecord.id)])}
                    >
                      <Trash2 className="h-4 w-4" /> Delete
                    </GlossyButton>
                  )}
                </div>
              </form>
            )}
          </div>
        )}
      </BottomSheetModal>

      <BottomSheetModal
        open={adminPwModalOpen}
        onClose={() => setAdminPwModalOpen(false)}
        title="Change My Administrator Password"
      >
        <form onSubmit={handleChangeOwnAdminPassword} className="space-y-3">
          {adminPwError && (
            <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-[var(--accent-rose)]">
              {adminPwError}
            </p>
          )}
          <GlossyInput
            label="Current Password"
            type="password"
            placeholder="Enter existing password"
            value={adminOldPw}
            onChange={(e) => setAdminOldPw(e.target.value)}
            required
          />
          <GlossyInput
            label="New Password"
            type="password"
            placeholder="Enter new strong password"
            value={adminNewPw}
            onChange={(e) => setAdminNewPw(e.target.value)}
            required
          />
          <GlossyInput
            label="Confirm New Password"
            type="password"
            placeholder="Re-enter new password"
            value={adminConfirmPw}
            onChange={(e) => setAdminConfirmPw(e.target.value)}
            required
          />
          <GlossyButton type="submit" disabled={adminPwBusy} className="w-full">
            {adminPwBusy ? "Updating Password..." : "Update Password"}
          </GlossyButton>
        </form>
      </BottomSheetModal>

      <BottomSheetModal
        open={Boolean(cascadePreview)}
        onClose={() => setCascadePreview(null)}
        title="Confirm Cascade Deletion"
      >
        {cascadePreview && (
          <div className="space-y-3">
            <p className="text-xs text-[var(--accent-rose)]">
              The following objects and related child records will be permanently deleted:
            </p>
            <ul className="max-h-60 space-y-1 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-prose)]">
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
