import { notFound } from "next/navigation";
import { CustomAdminCRMClient } from "@/components/admin/CustomAdminCRMClient";

export const dynamic = "force-dynamic";

export default async function ObscuredAdminPortalPage({
  params,
}: {
  params: Promise<{ adminSlug: string; rest?: string[] }>;
}) {
  const { adminSlug } = await params;
  const expectedSlug = (process.env.CUSTOM_ADMIN_ROUTE || "").trim().replace(/^\/|\/$/g, "");

  if (!expectedSlug || adminSlug !== expectedSlug) {
    notFound();
  }

  return <CustomAdminCRMClient adminSlug={adminSlug} />;
}
