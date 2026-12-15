import { NextRequest, NextResponse } from "next/server";

const STATIC_EXT_RE = /\.(?:png|jpg|jpeg|gif|webp|svg|ico|css|js|map|woff2?|ttf|json|txt|xml)$/i;

function resolveHostname(request: NextRequest): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  const rawHost = forwardedHost || request.headers.get("host") || request.nextUrl.hostname || "";
  return rawHost.split(",")[0].trim().split(":")[0].toLowerCase();
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/profile") ||
    pathname === "/favicon.ico" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    STATIC_EXT_RE.test(pathname)
  ) {
    return NextResponse.next();
  }

  const hostname = resolveHostname(request);
  const blogHost = (process.env.NEXT_PUBLIC_BLOG_HOST || "").split(":")[0].trim().toLowerCase();
  const lmsHost = (process.env.NEXT_PUBLIC_LMS_HOST || "").split(":")[0].trim().toLowerCase();

  const isBlogSubdomain = Boolean((blogHost && hostname === blogHost) || hostname.startsWith("blog."));
  const isLmsSubdomain = Boolean((lmsHost && hostname === lmsHost) || hostname.startsWith("lms."));

  if (!isBlogSubdomain && !isLmsSubdomain) {
    return NextResponse.next();
  }

  // Strictly block obscured superuser admin CRM routes on public blog/lms subdomains
  const adminRouteKey = "CUSTOM_ADMIN_ROUTE";
  const obscuredAdminRoute = (process.env[adminRouteKey] || "vault-crm-admin").replace(/^\/+|\/+$/g, "");
  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname === `/${obscuredAdminRoute}` ||
    pathname.startsWith(`/${obscuredAdminRoute}/`)
  ) {
    return new NextResponse("Not Found", { status: 404 });
  }

  if (isBlogSubdomain && !pathname.startsWith("/blog")) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = pathname === "/" ? "/blog" : `/blog${pathname}`;
    return NextResponse.rewrite(rewriteUrl);
  }

  if (isLmsSubdomain && !pathname.startsWith("/lms")) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = pathname === "/" ? "/lms" : `/lms${pathname}`;
    return NextResponse.rewrite(rewriteUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
