import { NextResponse, type NextRequest } from "next/server";
import { LEGACY_SESSION_COOKIE, SESSION_COOKIE } from "@/lib/env";

const APP_PREFIX = "/app";
const LOGIN_PATH = "/app/login";
const isProduction = process.env.NODE_ENV === "production";
const isDevelopment = process.env.NODE_ENV === "development";

/**
 * Per-request nonce for style-src (see below). script-src deliberately does
 * NOT use the nonce/'strict-dynamic' combo: with Cache Components the page
 * shell is prerendered, so framework chunk <script src> tags are emitted
 * without a nonce (and cached HTML carries a stale one). 'strict-dynamic'
 * ignores 'self', so it blocked every chunk — server-rendered pages looked
 * fine but hydration was dead prod-wide (chat dock, theme toggle, landing
 * widget). 'self' still blocks third-party scripts; 'unsafe-inline' is the
 * price of a cached shell, and the nonce machinery stays for style-src.
 *
 * style elements get the nonce; inline style *attributes* (progress
 * widths, timeline heights) cannot be nonce'd and are covered by the
 * separate style-src-attr 'unsafe-inline' instead.
 */
function contentSecurityPolicy(nonce: string): string {
  // Browser code only ever fetches same-origin /api shims (see
  // src/lib/proxy/browser.ts) — the proxy origin is deliberately NOT
  // in connect-src, so "browser never calls AgentsProxy directly" is
  // enforced by policy, not just convention. The localhost entries
  // below are dev-only (and dev sends Report-Only anyway).
  const connectSrc = [
    "'self'",
    ...(isProduction
      ? []
      : ["http://localhost:8080", "http://127.0.0.1:8080", "ws://localhost:3000"]),
  ]
    .filter(Boolean)
    .join(" ");

  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
    // <style> elements require the nonce; dynamic style attributes
    // (progress widths, timeline heights) are explicitly allowed by
    // style-src-attr instead of opening all of style-src.
    `style-src 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "media-src 'self'",
    `connect-src ${connectSrc}`,
    "frame-src https://www.google.com https://maps.google.com",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    ...(isProduction ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/**
 * Optimistic redirect gate for /app using the proxy session cookie.
 * Real role/is_active validation stays in (protected)/layout.tsx
 * (which calls /v1/auth/me). The session is validated there, not in
 * the middleware — this is just the fast pre-check.
 *
 * Also generates the CSP nonce for every HTML route. API and static
 * asset routes are excluded by the matcher below.
 */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // The nonce is consumed by style elements (see contentSecurityPolicy);
  // script-src has no nonce by design (see the header comment above).
  requestHeaders.set("Content-Security-Policy", policy);

  const responseHeader = isProduction
    ? "Content-Security-Policy"
    : "Content-Security-Policy-Report-Only";

  const { pathname } = request.nextUrl;
  // Accept the legacy cookie so a deploy does not sign everyone out; new
  // logins write the hardened __Host- cookie.
  const hasSession = Boolean(
    request.cookies.get(SESSION_COOKIE)?.value ??
      request.cookies.get(LEGACY_SESSION_COOKIE)?.value
  );

  if (pathname.startsWith(APP_PREFIX) && pathname !== LOGIN_PATH && !hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = LOGIN_PATH;
    const redirect = NextResponse.redirect(url);
    redirect.headers.set(responseHeader, policy);
    return redirect;
  }

  // Do NOT redirect LOGIN -> /app on hasSession. Stale/invalid cookies caused
  // infinite loop: login (hasSession true) -> /app -> layout 401 -> /app/login -> /app ...
  // Real validation lives in (protected)/layout.tsx which clears invalid cookies.
  // If session is valid, the login page's server action will setSession and redirect anyway.

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set(responseHeader, policy);
  return response;
}

export const config = {
  matcher: [
    // HTML routes only. Skip API, Next internals, and static metadata/assets.
    "/((?!api|_next/static|_next/image|favicon.ico|sw.js|icons|manifest.webmanifest|robots.txt|sitemap.xml|opengraph-image|apple-icon|icon-32.png).*)",
  ],
};
