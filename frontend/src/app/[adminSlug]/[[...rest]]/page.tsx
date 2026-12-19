import { headers } from "next/headers";
import { notFound } from "next/navigation";
import {
  CustomAdminCRMClient,
  type AdminSchemaResponse,
  type AdminNotificationsPayload,
  type CrmAppKey,
} from "@/components/admin/CustomAdminCRMClient";
import { getServerApiBaseUrl } from "@/lib/clientApi";

export const dynamic = "force-dynamic";

function resolveAppGroup(appLabel: string): CrmAppKey {
  if (appLabel === "blog") return "blog";
  if (appLabel === "lms") return "lms";
  return "core";
}

export default async function ObscuredAdminPortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ adminSlug: string; rest?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { adminSlug } = await params;
  const expectedSlug = (process.env.CUSTOM_ADMIN_ROUTE || "").trim().replace(/^\/|\/$/g, "");

  if (!expectedSlug || adminSlug !== expectedSlug) {
    notFound();
  }

  const backendPrefix = (process.env.CUSTOM_ADMIN_API_PREFIX || "api/v1/secret-portal-ops/")
    .trim()
    .replace(/^\/|\/$/g, "");
  const serverBase = `${getServerApiBaseUrl()}/${backendPrefix}`;
  const reqHeaders = await headers();
  const cookieHeader = reqHeaders.get("cookie") || "";

  let initialAuthenticated = false;
  let initialSchema: AdminSchemaResponse | null = null;
  let initialNotifications: AdminNotificationsPayload | null = null;

  if (cookieHeader) {
    try {
      const verifyRes = await fetch(`${serverBase}/auth/verify/`, {
        headers: { cookie: cookieHeader },
        cache: "no-store",
      });
      if (verifyRes.ok) {
        const verifyData = (await verifyRes.json()) as { authenticated?: boolean };
        initialAuthenticated = Boolean(verifyData.authenticated);
      }
      if (initialAuthenticated) {
        const [sRes, bRes] = await Promise.all([
          fetch(`${serverBase}/schema/`, { headers: { cookie: cookieHeader }, cache: "no-store" }),
          fetch(`${serverBase}/notifications/`, { headers: { cookie: cookieHeader }, cache: "no-store" }),
        ]);
        if (sRes.ok) initialSchema = (await sRes.json()) as AdminSchemaResponse;
        if (bRes.ok) initialNotifications = (await bRes.json()) as AdminNotificationsPayload;
      }
    } catch {
      // Fall back safely to unauthenticated login form
    }
  }

  const sp = await searchParams;
  const pick = (k: string): string => {
    const val = sp[k];
    return Array.isArray(val) ? String(val[0] || "") : String(val || "");
  };

  const paramApp = pick("app");
  const validApp: CrmAppKey | null =
    paramApp === "core" || paramApp === "blog" || paramApp === "lms" ? paramApp : null;
  const paramView = pick("view");
  const paramModel = pick("model");

  let initialApp: CrmAppKey | null = validApp;
  let initialView: "dashboard" | "model" | "grading" | "history" = "dashboard";
  let initialModel = null;

  if (initialAuthenticated && initialSchema) {
    if (paramView === "grading") {
      initialApp = validApp || "lms";
      initialView = "grading";
    } else if (paramView === "history") {
      initialView = "history";
    } else if (paramModel.includes("/")) {
      const [mApp, mName] = paramModel.split("/", 2);
      const found = initialSchema.apps[mApp]?.find((m) => m.model_name === mName) || null;
      if (found) {
        initialApp = validApp || resolveAppGroup(found.app_label);
        initialView = "model";
        initialModel = found;
      }
    }
  }

  return (
    <CustomAdminCRMClient
      adminSlug={adminSlug}
      initialAuthenticated={initialAuthenticated}
      initialSchema={initialSchema}
      initialNotifications={initialNotifications}
      initialApp={initialApp}
      initialView={initialView}
      initialModel={initialModel}
      initialQ={pick("q")}
      initialOrdering={pick("o")}
      initialPage={Math.max(1, Number(pick("page") || "1") || 1)}
    />
  );
}
