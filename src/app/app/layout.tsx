import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { headers } from "next/headers";
import ThemeProvider from "@/components/app/ThemeProvider";
import Shuttlecock from "@/components/icons/Shuttlecock";

export const metadata: Metadata = {
  title: "Centrum Manager",
  robots: { index: false, follow: false },
};

/**
 * PPR (cacheComponents): this layout is a static shell; the nonce read
 * (headers()) sits inside AppLayoutContent's Suspense hole, so the shell
 * can be served instantly while the per-request CSP nonce resolves.
 * Auth/data still run per-request inside the hole — nothing about the
 * /app section is prerendered with user data.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-svh items-center justify-center bg-zinc-100 dark:bg-zinc-950"
          aria-busy="true"
        >
          <span role="status" className="sr-only">
            Memuat…
          </span>
          <Shuttlecock
            aria-hidden="true"
            className="h-10 w-10 text-zinc-400 motion-safe:animate-bounce dark:text-zinc-500"
            strokeWidth={1.5}
          />
        </div>
      }
    >
      <AppLayoutContent>{children}</AppLayoutContent>
    </Suspense>
  );
}

async function AppLayoutContent({ children }: { children: React.ReactNode }) {
  await connection();
  // CSP is generated per request in src/proxy.ts. script-src allows
  // 'unsafe-inline' (no script nonce by design — see src/proxy.ts), so
  // this pre-paint theme script runs inline without a nonce; the
  // nonce prop below is harmless and kept for the style nonce flow.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <>
      {/* Set .dark on the manager wrapper before paint to avoid theme flash.
          Scoped to #manager-root so the public landing always stays light. */}
      <script
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: `(function(){try{var s=localStorage.getItem("cba-manager-theme");var d=s?s==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;s==="system"&&(d=window.matchMedia("(prefers-color-scheme: dark)").matches);if(d){requestAnimationFrame(function(){var r=document.getElementById("manager-root");if(r)r.classList.add("dark")})} }catch(e){}})();`,
        }}
      />
      <ThemeProvider>{children}</ThemeProvider>
    </>
  );
}
