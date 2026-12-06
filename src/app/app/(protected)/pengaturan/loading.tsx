import { Users, Wallet } from "lucide-react";
import Shuttlecock from "@/components/icons/Shuttlecock";
import { ValueBar } from "@/components/app/PageSkeleton";

/**
 * Settings frame skeleton: the page's three real section cards with real
 * headings — only the rows/values inside are bars. (The generic form
 * variant grey-blocked the whole content area on every navigation here.)
 */
export default function Loading() {
  const sectionCls =
    "rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900";
  const sectionTitleCls =
    "mb-3 flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50";
  return (
    <div className="space-y-5" aria-busy="true">
      <span role="status" className="sr-only">
        Memuat…
      </span>

      <section className={sectionCls}>
        <h2 className={sectionTitleCls}>
          <Shuttlecock className="h-4 w-4" /> Lapangan
        </h2>
        <ul className="mb-3 space-y-1.5">
          {[0, 1].map((i) => (
            <li
              key={i}
              className="flex items-center gap-2 rounded-xl bg-zinc-100 px-2.5 py-2 dark:bg-zinc-800"
            >
              <ValueBar className="h-9 flex-1" />
              <ValueBar className="h-9 w-24 shrink-0" />
            </li>
          ))}
        </ul>
        <ValueBar className="h-11 w-full rounded-xl" />
      </section>

      <section className={sectionCls}>
        <h2 className={sectionTitleCls}>
          <Wallet className="h-4 w-4" /> Aturan Harga
        </h2>
        <div className="mb-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 p-3">
          <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Berlaku sekarang
          </p>
          <p className="mt-1">
            <ValueBar className="h-4 w-64 max-w-full" />
          </p>
        </div>
        <ValueBar className="h-11 w-full rounded-xl" />
      </section>

      <section className={sectionCls}>
        <h2 className="mb-1 flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
          <Users className="h-4 w-4" /> Staf
        </h2>
        <p className="mb-3 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          Buat akun pegawai langsung dari sini, lalu bagikan email &amp; password.
          Nonaktifkan akses kapan pun tanpa menghapus data.
        </p>
        <ValueBar className="h-11 w-full rounded-xl" />
        <ul className="mt-3 space-y-2">
          {[0, 1].map((i) => (
            <li
              key={i}
              className="flex items-center justify-between gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 py-2.5"
            >
              <div className="min-w-0">
                <ValueBar className="h-4 w-36 max-w-full" />
                <p className="mt-1">
                  <ValueBar className="h-3 w-24" />
                </p>
              </div>
              <ValueBar className="h-8 w-24 shrink-0" />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
