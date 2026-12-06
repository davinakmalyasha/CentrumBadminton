import { Suspense } from "react";
import Link from "next/link";
import { requireOwnerPage } from "@/lib/guard";
import { DataUnavailable, firstError } from "@/components/app/EmptyState";
import { formatIDR } from "@/lib/availability";
import { isLiveSale, summarizeSales } from "@/lib/kantin";
import { proxyFetch } from "@/lib/proxy/client";
import { PROXY_PREFIX } from "@/lib/env";
import { ChevronLeft, ChevronRight, Download, ShoppingBasket } from "lucide-react";
import {
  addMonths,
  currentMonthKey,
  monthEndExclusive,
  monthStart,
  formatMonthLabel,
} from "@/lib/months";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "Kantin · Centrum Manager" };

/** One month of sales is requested up to this many rows. */
const SALES_CAP = 1000;
/**
 * Line items live behind one request per sale. Detail aggregates are built
 * from at most this many sales; beyond it the report says so instead of
 * presenting a partial modal/profit as final.
 */
const DETAIL_CAP = 500;

type SaleRow = {
  id: string;
  total: number;
  created_at: string;
  voided_at: string | null;
};

type ItemRow = {
  qty: number;
  unit_price: number;
  unit_cost: number;
  product_name: string;
};

type Supabase = Awaited<ReturnType<typeof requireOwnerPage>>;

/**
 * Static frame first: the month stepper paints instantly. The report card
 * (sales + per-sale item fan-out — the slowest read in Laporan) resolves
 * in the island below, whose fallback is the same card with real labels,
 * real export buttons, and skeleton values.
 */
export default async function LaporanKantinPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : currentMonthKey();

  const supabase = await requireOwnerPage();

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/app/laporan/kantin?month=${addMonths(month, -1)}`}
          className="manager-tap flex h-9 w-9 min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          aria-label="Bulan sebelumnya"
        >
          <ChevronLeft className="h-4 w-4" />
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-black capitalize tracking-tight text-zinc-900 dark:text-zinc-50">
            {formatMonthLabel(month)}
          </h1>
        </div>
        <Link
          href={`/app/laporan/kantin?month=${addMonths(month, 1)}`}
          className="manager-tap flex h-9 w-9 min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          aria-label="Bulan berikutnya"
        >
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      <Suspense fallback={<LaporanKantinFallback month={month} />}>
        <LaporanKantinData supabase={supabase} month={month} />
      </Suspense>
    </div>
  );
}

/** Report card frame: real heading + export buttons, skeleton figures. */
function LaporanKantinFallback({ month }: { month: string }) {
  return (
    <section
      aria-busy="true"
      className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
          <ShoppingBasket className="h-4 w-4" /> Kantin
        </h2>
        <div className="flex gap-1">
          <a
            href={`/api/reports/export?type=kantin&month=${month}`}
            className="manager-tap inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1 text-[10px] font-bold text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"
          >
            <Download className="h-3 w-3" /> CSV
          </a>
          <a
            href={`/api/reports/export?type=kantin&month=${month}&format=xlsx`}
            className="manager-tap inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2 py-1 text-[10px] font-black text-white"
          >
            <Download className="h-3 w-3" /> Excel
          </a>
        </div>
      </div>
      <div className="space-y-2">
        <div className="grid grid-cols-3 gap-2 text-center">
          {["Omzet", "Modal", "Laba kotor"].map((label) => (
            <div key={label} className="rounded-xl bg-zinc-100 py-2 dark:bg-zinc-800">
              <p className="text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400">
                {label}
              </p>
              <p className="mt-1">
                <ValueBar className="h-4 w-20 max-w-full" />
              </p>
            </div>
          ))}
        </div>
        <ValueBar className="h-3 w-52 max-w-full" />
        <ul className="space-y-1">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center gap-2">
              <ValueBar className="h-3 w-4 shrink-0" />
              <ValueBar className="h-3 flex-1" />
              <ValueBar className="h-3 w-8 shrink-0" />
              <ValueBar className="h-3 w-20 shrink-0" />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

async function LaporanKantinData({
  supabase,
  month,
}: {
  supabase: Supabase;
  month: string;
}) {
  const start = monthStart(month);
  const endEx = monthEndExclusive(month);

  const kantinSalesRes = await supabase
    .from("kantin_sales")
    .select("id,total,created_at,voided_at")
    .gte("created_at", `${start}T00:00:00+07:00`)
    .lt("created_at", `${endEx}T00:00:00+07:00`)
    .limit(SALES_CAP);

  const readError = firstError(kantinSalesRes);
  if (readError) {
    return <DataUnavailable detail={readError} />;
  }

  const rawSales = (kantinSalesRes.data ?? []) as SaleRow[];
  // A voided sale is a record of a refund, not takings. Every revenue,
  // transaction-count, COGS and top-product aggregate below uses the live
  // subset; the row itself is still visible in Kantin → Riwayat.
  const salesSummary = summarizeSales(rawSales);
  const kantinSales = rawSales.filter(isLiveSale);
  const salesTruncated = kantinSalesRes.truncated === true;
  const salesAtCap = rawSales.length >= SALES_CAP;

  // Real COGS + top products via GET /kantin/sales/{id}/items
  // (one sale at a time; cap the detail fan-out so a busy month cannot
  // turn the report into hundreds of sequential proxy calls).
  const detailSales = kantinSales.slice(0, DETAIL_CAP);
  const itemResults = await Promise.all(
    detailSales.map(async (s) => {
      try {
        const res = await proxyFetch<{ items: ItemRow[] }>(
          `${PROXY_PREFIX}/kantin/sales/${s.id}/items`
        );
        return { ok: true as const, items: res.items ?? [] };
      } catch {
        // One bad sale must not kill the report, but it must not be
        // silently presented as a sale with zero items either.
        return { ok: false as const, items: [] as ItemRow[] };
      }
    })
  );
  const detailFailures = itemResults.filter((r) => !r.ok).length;
  const detailsCapped = kantinSales.length > DETAIL_CAP;
  const detailsIncomplete = detailFailures > 0 || detailsCapped;
  const detailsUnknown = detailSales.length > 0 && detailFailures === detailSales.length;
  const kantinItems = itemResults.flatMap((r) => r.items);

  const kRevenue = salesSummary.revenue;
  const kCogs = kantinItems.reduce(
    (a, i) => a + Number(i.unit_cost ?? 0) * Number(i.qty ?? 0),
    0
  );
  const kProfit = kRevenue - kCogs;
  const kTransactions = salesSummary.count;
  const kQty = kantinItems.reduce((a, i) => a + Number(i.qty ?? 0), 0);
  const topMap = new Map<string, { qty: number; revenue: number }>();
  for (const i of kantinItems) {
    const name = String(i.product_name ?? "Lainnya");
    const cur = topMap.get(name) ?? { qty: 0, revenue: 0 };
    cur.qty += Number(i.qty ?? 0);
    cur.revenue += Number(i.unit_price ?? 0) * Number(i.qty ?? 0);
    topMap.set(name, cur);
  }
  const kTop: Array<[string, { qty: number; revenue: number }]> = [
    ...topMap.entries(),
  ]
    .sort((a, b) => b[1].revenue - a[1].revenue)
    .slice(0, 5);

  const detailWarning = detailsIncomplete
    ? [
        detailFailures > 0
          ? `${detailFailures} rincian transaksi gagal dimuat`
          : null,
        detailsCapped
          ? `hanya ${DETAIL_CAP} dari ${kTransactions} transaksi pertama yang dimuat`
          : null,
      ]
        .filter(Boolean)
        .join("; ")
    : null;

  return (
    <>
      {(salesTruncated || salesAtCap || detailWarning) && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
        >
          {(salesTruncated || salesAtCap) && (
            <p>
              {salesTruncated
                ? `Data penjualan bulan ini melebihi batas ${SALES_CAP} baris, jadi Omzet dan jumlah transaksi hanya menghitung bagian yang terambil.`
                : `Data penjualan bulan ini mencapai batas ${SALES_CAP} baris; jika ada transaksi lain, Omzet dan jumlah transaksi di atas belum menghitungnya.`}
            </p>
          )}
          {detailWarning && (
            <p className={salesTruncated || salesAtCap ? "mt-1" : undefined}>
              Modal, laba, dan produk terlaris dihitung dari rincian yang
              berhasil dimuat ({detailWarning}).
            </p>
          )}
        </div>
      )}

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
            <ShoppingBasket className="h-4 w-4" /> Kantin
          </h2>
          <div className="flex gap-1">
            <a
              href={`/api/reports/export?type=kantin&month=${month}`}
              className="manager-tap inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2 py-1 text-[10px] font-bold text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"
            >
              <Download className="h-3 w-3" /> CSV
            </a>
            <a
              href={`/api/reports/export?type=kantin&month=${month}&format=xlsx`}
              className="manager-tap inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2 py-1 text-[10px] font-black text-white"
            >
              <Download className="h-3 w-3" /> Excel
            </a>
          </div>
        </div>
        {kTransactions === 0 ? (
          <div className="space-y-1">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Belum ada penjualan kantin bulan ini.
            </p>
            {salesSummary.voidedCount > 0 && (
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                {salesSummary.voidedCount} penjualan dibatalkan tidak
                dihitung sebagai omzet.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-zinc-100 py-2 dark:bg-zinc-800">
                <p className="text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400">
                  Omzet
                </p>
                <p className="text-sm font-black text-zinc-900 dark:text-zinc-50">
                  {formatIDR(kRevenue)}
                </p>
              </div>
              <div className="rounded-xl bg-zinc-100 py-2 dark:bg-zinc-800">
                <p className="text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400">
                  Modal
                </p>
                <p className="text-sm font-black text-red-500">
                  {detailsUnknown ? "—" : `−${formatIDR(kCogs)}`}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50 py-2">
                <p className="text-[10px] font-bold uppercase text-emerald-600">
                  Laba kotor
                </p>
                <p className="text-sm font-black text-emerald-700">
                  {detailsUnknown ? "—" : formatIDR(kProfit)}
                </p>
              </div>
            </div>
            <p className="text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
              {detailsUnknown
                ? "Rincian item tidak tersedia"
                : `${kQty} item${detailsIncomplete ? " (sebagian)" : ""}`}{" "}
              · {kTransactions} transaksi
              {salesSummary.voidedCount > 0
                ? ` · ${salesSummary.voidedCount} dibatalkan`
                : ""}
            </p>
            {kTop.length > 0 && (
              <ul className="space-y-1">
                {kTop.map(([name, t], idx) => (
                  <li key={name} className="flex items-center gap-2 text-xs">
                    <span className="w-4 text-center font-black text-zinc-500 dark:text-zinc-400">
                      {idx + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-semibold text-zinc-800 dark:text-zinc-100">
                      {name}
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">{t.qty}×</span>
                    <span className="w-20 flex-shrink-0 text-right font-bold text-zinc-900 dark:text-zinc-50">
                      {formatIDR(t.revenue)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>
    </>
  );
}
