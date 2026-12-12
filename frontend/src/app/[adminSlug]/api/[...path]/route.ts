import { NextRequest, NextResponse } from "next/server";
import { getServerApiBaseUrl } from "@/lib/clientApi";

function getAdminRouteSlug(): string {
  return (process.env.CUSTOM_ADMIN_ROUTE || "").trim().replace(/^\/|\/$/g, "");
}

function getBackendAdminPrefix(): string {
  return (process.env.CUSTOM_ADMIN_API_PREFIX || "api/v1/secret-portal-ops/").trim().replace(/^\/|\/$/g, "");
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ adminSlug: string; path: string[] }> }
) {
  const { adminSlug, path } = await context.params;
  const expectedSlug = getAdminRouteSlug();
  if (!expectedSlug || adminSlug !== expectedSlug) {
    return NextResponse.json({ detail: "Not found." }, { status: 404 });
  }

  const targetPath = path.join("/");
  const search = req.nextUrl.search || "";
  const trailingSlash = targetPath.endsWith("/") ? "" : "/";
  const targetUrl = `${getServerApiBaseUrl()}/${getBackendAdminPrefix()}/${targetPath}${trailingSlash}${search}`;

  const forwardHeaders = new Headers();
  const cookieHeader = req.headers.get("cookie");
  const csrfHeader = req.headers.get("x-csrftoken");
  const contentType = req.headers.get("content-type");
  if (cookieHeader) forwardHeaders.set("cookie", cookieHeader);
  if (csrfHeader) forwardHeaders.set("x-csrftoken", csrfHeader);
  if (contentType) forwardHeaders.set("content-type", contentType);

  const method = req.method.toUpperCase();
  const body = ["GET", "HEAD"].includes(method) ? undefined : await req.arrayBuffer();

  const upstream = await fetch(targetUrl, {
    method,
    headers: forwardHeaders,
    body,
    redirect: "manual",
  });

  const respHeaders = new Headers();
  const upstreamType = upstream.headers.get("content-type");
  const upstreamDisposition = upstream.headers.get("content-disposition");
  if (upstreamType) respHeaders.set("content-type", upstreamType);
  if (upstreamDisposition) respHeaders.set("content-disposition", upstreamDisposition);

  const setCookies = upstream.headers.getSetCookie?.() || [];
  for (const sc of setCookies) {
    respHeaders.append("set-cookie", sc);
  }

  const rawBody = upstream.status === 204 ? null : await upstream.arrayBuffer();
  return new NextResponse(rawBody, { status: upstream.status, headers: respHeaders });
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PATCH = handleProxy;
export const PUT = handleProxy;
export const DELETE = handleProxy;
