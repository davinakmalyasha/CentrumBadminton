import { Suspense } from "react";
import { createClient, proxyFetch } from "@/lib/proxy/client";
import { getRole } from "@/lib/guard";
import { PROXY_PREFIX } from "@/lib/env";
import KantinSubnav from "@/components/app/kantin/KantinSubnav";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Inbox } from "lucide-react";
import { addDaysISO, formatDateID, formatIDR, todayISO } from "@/lib/availability";
import { isLiveSale, summarizeSales } from "@/lib/kantin";
import VoidSaleButton from "@/components/app/kantin/VoidSaleButton";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "Kantin · Riwayat · Centrum Manager" };

type SRow = {
  id: string;
  total: number;
  method: string;
  customer_name: string | null;
  note: string | null;
  created_at: string;
  recorded_by: string | null;
  /**
   * The recorder's name, joined by the backend.
   *
   * This used to come from an embedded `profiles(full_name)` relation, which
   * this connector never resolved -- every row rendered "Dicatat: —" as if
   * nobody had rung it up. Voiding now also records who voided it.
   */
  recorded_by_name: string | null;
  voided_at: string | null;
  voided_by: string | null;
  kantin_sale_items: Array<{
    id: string;
    product_name: string;
    qty: number;
    unit_price: number;
  }>;
};

/**
 * Static frame first: date stepper + subnav need only the URL's date. The
 * day total and sale list arrive in the island (per-sale item fetches make
 * this the slowest kantin page — exactly why its frame must not wait).
 */
export default async function KantinRiwayatPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const sp = await searchParams;
  const today = todayISO();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/app/kantin/riwayat?date=${addDaysISO(date, -1)}`}
          className="manager-tap flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          aria-label="Hari sebelumnya"
        >
          <ChevronLeft className="h-4 w-4" />
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
            {date === today ? "Hari Ini" : formatDateID(date)}
          </h1>
          {date === today && (
            <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              {formatDateID(date)}
            </p>
          )}
        </div>
        <Link
          href={`/app/kantin/riwayat?date=${addDaysISO(date, 1)}`}
          className="manager-tap flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          aria-label="Hari berikutnya"
        >
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      <KantinSubnav active="/app/kantin/riwayat" />

      <Suspense fallback={<RiwayatFallback />}>
        <RiwayatData date={date} />
      </Suspense>
    </div>
  );
}

/** Dark total card + sale rows: real labels, skeleton values. */
function RiwayatFallback() {
  return (
    <div aria-busy="true" className="space-y-4">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50">
        <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-300/80">
          Total penjualan kantin
        </p>
        <p className="mt-1">
          <ValueBar tone="dark" className="h-9 w-44" />
        </p>
        <p className="mt-1">
          <ValueBar tone="dark" className="h-3 w-56 max-w-full" />
        </p>
      </div>
      <ul className="space-y-2">
        {[0, 1].map((i) => (
          <li
            key={i}
            className="rounded-2xl border border-dashed border-zinc-300 p-3.5 dark:border-zinc-700 dark:bg-zinc-900"
          >
            <ValueBar className="h-4 w-36 max-w-full" />
            <p className="mt-1.5">
              <ValueBar className="h-3 w-52 max-w-full" />
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

async function RiwayatData({ date }: { date: string }) {
  const next = addDaysISO(date, 1);

  const supabase = await createClient();
  const [salesRes, isOwner] = await Promise.all([
supabase
      .from("kantin_sales")
      .select(
        "id,total,method,customer_name,note,created_at,recorded_by,recorded_by_name,voided_at,voided_by"
      )
      .gte("created_at", `${date}T00:00:00+07:00`)
      .lt("created_at", `${next}T00:00:00+07:00`)
      .order("created_at", { ascending: false })
      .limit(1000),
    getRole().then((r) => r === "owner"),
  ]);
  const owner = isOwner;

  // Voided sales stay in this list -- it is the record of what happened --
  // but they are not part of the day's takings. Counting them was possible
  // only because voiding used to delete the row, so the total quietly grew
  // by exactly the amounts the owner had just given back.
  //
  // Totals come from every row the query returned, not just the 100 rows
  // whose line items are shown below; otherwise a busy day under-reported
  // its takings without saying so.
  const rawSales = (salesRes.data ?? []) as unknown as SRow[];
  const salesSummary = summarizeSales(rawSales);
  const voidedCount = salesSummary.voidedCount;
  // Line items live behind GET /kantin/sales/{id}/items — fetch per
  // recent sale for the visible list (cap 100) instead of the dead join.
  const displaySales = rawSales.slice(0, 100);
  const sales = await Promise.all(
    displaySales.map(async (s) => {
      try {
        const res = await proxyFetch<{
          items: Array<{ id: string; product_name: string; qty: number; unit_price: number }>;
        }>(`${PROXY_PREFIX}/kantin/sales/${s.id}/items`);
        return { ...s, kantin_sale_items: res.items ?? [] };
      } catch {
        return { ...s, kantin_sale_items: [] as SRow["kantin_sale_items"] };
      }
    })
  );
  // Sorted live-only first so the day's takings lead, then the corrections
  // underneath them.
  const ordered = [...sales].sort(
    (a, b) => Number(Boolean(a.voided_at)) - Number(Boolean(b.voided_at))
  );
  // Only the live sales count towards the day's takings.
  const dayTotal = salesSummary.revenue;
  const cash = rawSales
    .filter((s) => isLiveSale(s) && s.method === "cash")
    .reduce((a, s) => a + Number(s.total), 0);
  const listCapped = rawSales.length > displaySales.length;
  const queryTruncated = salesRes.truncated === true;
  const queryAtCap = rawSales.length >= 1000;

  return (
    <>
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 text-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50">
        <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-300/80">
          Total penjualan kantin
        </p>
        <p className="mt-1 text-3xl font-black tracking-tight">{formatIDR(dayTotal)}</p>
<p className="mt-1 text-xs font-semibold text-zinc-300/80">
          Cash {formatIDR(cash)} · QRIS {formatIDR(dayTotal - cash)} · {rawSales.length}{" "}
          transaksi
          {voidedCount > 0 ? ` · ${voidedCount} dibatalkan` : ""}
        </p>
      </div>

      {(queryTruncated || queryAtCap || listCapped) && (
        <p
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
        >
          {queryTruncated
            ? "Data penjualan hari ini melebihi batas tampilan, jadi total di atas hanya menghitung bagian yang terambil."
            : queryAtCap
              ? "Data penjualan hari ini mencapai batas 1.000 baris; jika ada transaksi lain, total di atas belum menghitungnya."
              : `Menampilkan ${displaySales.length} transaksi terbaru dari ${rawSales.length}; total tetap menghitung semua transaksi yang termuat.`}
        </p>
      )}

      {rawSales.length === 0 ? (
        <div className="manager-rise rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
          <span
            aria-hidden="true"
            className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
          >
            <Inbox className="h-5 w-5" strokeWidth={1.75} />
          </span>
          Belum ada penjualan di tanggal ini.
        </div>
      ) : (
        <ul className="manager-stagger space-y-2">
{ordered.map((s) => {
            const items = (s.kantin_sale_items ?? []) as SRow["kantin_sale_items"];
            const time = new Intl.DateTimeFormat("id-ID", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "Asia/Jakarta",
            }).format(new Date(s.created_at));
            const voidTime = s.voided_at
              ? new Intl.DateTimeFormat("id-ID", {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Asia/Jakarta",
                }).format(new Date(s.voided_at))
              : null;
            return (
              <li
                key={s.id}
                className={`rounded-2xl border p-3.5 dark:bg-zinc-900 ${
                  s.voided_at
                    ? "border-zinc-200 bg-zinc-50 opacity-70 dark:border-zinc-800"
                    : "border-zinc-200 bg-white dark:border-zinc-800"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-black text-zinc-900 dark:text-zinc-50">
                      {s.voided_at ? (
                        <span className="line-through decoration-zinc-400">
                          {formatIDR(Number(s.total))}
                        </span>
                      ) : (
                        formatIDR(Number(s.total))
                      )}
                      <span className="ml-2 rounded-full bg-zinc-100 px-2 py-0.5 text-[9px] font-bold uppercase text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                        {s.method}
                      </span>
                      <span className="ml-1 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">· {time}</span>
                      {s.voided_at && (
                        <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[9px] font-bold uppercase text-red-700 dark:bg-red-950 dark:text-red-300">
                          dibatalkan {voidTime}
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                      {items.map((i) => `${i.product_name} ×${i.qty}`).join(", ")}
                      {s.customer_name ? ` · ${s.customer_name}` : ""}
                    </p>
                    {s.note && (
                      <p className="truncate text-[10px] italic text-zinc-500 dark:text-zinc-400">{s.note}</p>
                    )}
<p className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                      Dicatat: {s.recorded_by_name ?? "—"}
                    </p>
                  </div>
                  {/* Already corrected; offering the button again would only
                      produce a conflict. */}
                  {owner && !s.voided_at && <VoidSaleButton saleId={s.id} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
