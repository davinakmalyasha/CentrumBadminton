"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, WifiOff } from "lucide-react";

/**
 * Mid-session connection state for the manager.
 *
 * A dropped connection used to surface only as failed server actions
 * with no explanation, and coming back online meant manually reloading
 * (losing scroll/form context). This guard:
 * - shows a persistent amber pill while offline, so stale data is never
 *   mistaken for live data, and
 * - on reconnect, calls router.refresh() automatically — server
 *   components re-render with fresh data without a full page reload.
 *
 * The hard-offline navigation case (no JS at all) is covered by the
 * service worker's static /offline.html fallback, which probes
 * /api/health and reloads itself.
 */
export default function ConnectionGuard() {
  const router = useRouter();
  const [offline, setOffline] = useState(
    () => typeof navigator !== "undefined" && !navigator.onLine,
  );

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => {
      setOffline(false);
      // Reconnect: refresh server data in place (no full reload, so
      // scroll position and client state survive the blip).
      router.refresh();
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, [router]);

  if (!offline) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[70] flex justify-center px-4">
      <div
        role="alert"
        className="manager-toast-in pointer-events-auto flex max-w-full items-center gap-2.5 rounded-full border border-amber-300 bg-amber-50 py-2 pr-2 pl-4 text-[13px] font-semibold text-amber-800 shadow-lg shadow-amber-900/10 dark:border-amber-900/60 dark:bg-amber-950/90 dark:text-amber-200"
      >
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">
          Koneksi terputus — data mungkin tidak akurat. Tersambung ulang otomatis…
        </span>
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-amber-500"
        />
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="manager-tap inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-amber-800 transition hover:bg-amber-100 focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:outline-none dark:bg-zinc-900 dark:text-amber-200 dark:hover:bg-zinc-800"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Muat ulang
        </button>
      </div>
    </div>
  );
}
