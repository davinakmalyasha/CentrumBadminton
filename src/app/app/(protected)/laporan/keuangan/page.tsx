import { Suspense } from "react";
import Link from "next/link";
import { requireOwnerPage } from "@/lib/guard";
import ClosingReportCard from "@/components/app/ClosingReportCard";
import { DataUnavailable, firstError } from "@/components/app/EmptyState";
import {
  computeOccupancy,
  addDaysISO,
  durationHours,
  formatDateID,
  formatHours,
  formatIDR,
  minutesOf,
  occupancyPercent,
  todayISO,
  type PricingRule,
} from "@/lib/availability";
import { OCCUPIES_COURT } from "@/lib/booking-status";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Shuttlecock from "@/components/icons/Shuttlecock";
import {
  addMonths,
  currentMonthKey,
  daysInMonth,
  monthEndExclusive,
  monthStart,
  formatMonthLabel,
} from "@/lib/months";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "Keuangan · Centrum Manager" };

type Supabase = Awaited<ReturnType<typeof requireOwnerPage>>;

/**
 * Static frame first: month stepper, closing-report card and the quick
 * Excel links need only the URL's month, so they paint instantly. Every
 * figure sits in the island below, whose fallback is the same cards with
 * real labels and skeleton values.
 */
export default async function LaporanPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : currentMonthKey();
  const today = todayISO();

  const supabase = await requireOwnerPage();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/app/laporan/keuangan?month=${addMonths(month, -1)}`}
          aria-label="Bulan sebelumnya"
          className="manager-tap flex h-9 w-9 min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100"
        >
          <ChevronLeft className="h-4 w-4" />
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-black capitalize tracking-tight text-zinc-900 dark:text-zinc-50">
            {formatMonthLabel(month)}
          </h1>
        </div>
        <Link
          href={`/app/laporan/keuangan?month=${addMonths(month, 1)}`}
          aria-label="Bulan berikutnya"
          className="manager-tap flex h-9 w-9 min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-100"
        >
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Closing report generator. This page is owner-only. */}
      <ClosingReportCard />

      {/* Quick Excel — Harian / Bulanan / Tahunan */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
          Export Excel — cepat
        </p>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/reports/export?date=${today}&format=xlsx`}
            className="manager-tap inline-flex min-h-[40px] items-center rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            Harian ({formatDateID(todayISO())})
          </a>
          <a
            href={`/api/reports/export?month=${month}&format=xlsx`}
            className="manager-tap inline-flex min-h-[40px] items-center rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            Bulanan ({formatMonthLabel(month)})
          </a>
          <a
            href={`/api/reports/export?year=${month.slice(0, 4)}&format=xlsx`}
            className="manager-tap inline-flex min-h-[40px] items-center rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-bold text-zinc-800 dark:text-zinc-100"
          >
            Tahunan ({month.slice(0, 4)})
          </a>
        </div>
      </div>

      <Suspense fallback={<KeuanganFallback month={month} />}>
        <KeuanganData supabase={supabase} month={month} today={today} />
      </Suspense>
    </div>
  );
}

/** Summary + section frames with real labels — only figures are bars. */
function KeuanganFallback({ month }: { month: string }) {
  return (
    <div aria-busy="true" className="space-y-5">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              Pendapatan kotor
            </p>
            <p className="mt-1">
              <ValueBar className="h-8 w-44" />
            </p>
          </div>
          <div className="flex gap-1.5">
            <a
              href={`/api/reports/export?month=${month}`}
              className="manager-tap inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-bold text-zinc-600 dark:text-zinc-300 transition hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
            <a
              href={`/api/reports/export?month=${month}&format=xlsx`}
              className="manager-tap inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-white transition hover:bg-emerald-600"
            >
              <Download className="h-3.5 w-3.5" /> Excel
            </a>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-zinc-100 dark:bg-zinc-800 py-2">
            <p className="text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400">Lapangan</p>
            <p className="mt-1">
              <ValueBar className="h-4 w-24" />
            </p>
          </div>
          <div className="rounded-xl bg-red-50 py-2">
            <p className="text-[10px] font-bold uppercase text-red-400">Beban</p>
            <p className="mt-1">
              <ValueBar className="h-4 w-24" />
            </p>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2">
          <span className="text-xs font-bold uppercase tracking-wide text-emerald-600">
            Laba bersih
          </span>
          <ValueBar className="h-5 w-32" />
        </div>
      </div>

      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
            <TrendingUp className="h-4 w-4" /> Okupansi
          </h2>
          <ValueBar className="h-4 w-12" />
        </div>
        <ul className="space-y-2">
          {[0, 1].map((i) => (
            <li key={i}>
              <div className="mb-0.5 flex justify-between">
                <ValueBar className="h-3 w-24" />
                <ValueBar className="h-3 w-28" />
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700" />
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
          <Flame className="h-4 w-4" /> Jam Terpopuler
        </h2>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2].map((i) => (
            <ValueBar key={i} className="h-7 w-24 rounded-full" />
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
          <Wallet className="h-4 w-4" /> Pendapatan Harian
        </h2>
        <div className="space-y-1">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <ValueBar className="h-3 w-6 shrink-0" />
              <div className="h-3.5 flex-1 overflow-hidden rounded-md bg-zinc-200 dark:bg-zinc-700" />
              <ValueBar className="h-3 w-20 shrink-0" />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

async function KeuanganData({
  supabase,
  month,
  today,
}: {
  supabase: Supabase;
  month: string;
  today: string;
}) {
  const start = monthStart(month);
  const endEx = monthEndExclusive(month);
  const nDays = daysInMonth(month);
  // A month-start lookup misses a rule that only took effect mid-month
  // (the seeded rule starts today). Use today while the month is current;
  // for past/future months use the last day, which is the latest rule that
  // could have applied during the month.
  const pricingDate =
    today >= start && today < endEx ? today : addDaysISO(endEx, -1);

  const [pricingForMonth, paymentsRes, bookingsRes, expensesRes, courtsRes] =
    await Promise.all([
      supabase.rpc<PricingRule[]>("get_pricing_for", { p_date: pricingDate }),
      supabase
        .from("payments")
        .select("amount,method,paid_at")
        .gte("paid_at", `${start}T00:00:00+07:00`)
        .lt("paid_at", `${endEx}T00:00:00+07:00`),
      supabase
        .from("bookings")
        .select("court_id,start_time,end_time,courts(name)")
        // The proxy defaults to status=confirmed when no status filter is
        // sent, which silently dropped checked_in/completed bookings from
        // this report. Ask for every status that actually holds a court.
        .in("status", OCCUPIES_COURT)
        .gte("booking_date", start)
        .lt("booking_date", endEx),
      supabase
        .from("expenses")
        .select("amount")
        .gte("spent_at", start)
        .lt("spent_at", endEx),
      supabase.from("courts").select("id,name").eq("is_active", true),
    ]);

  const pRule = pricingForMonth.data?.[0];

  const payments = (paymentsRes.data ?? []) as Array<{
    amount: number;
    method: string;
    paid_at: string;
  }>;
  const bookings = (bookingsRes.data ?? []) as unknown as Array<{
    court_id: string;
    start_time: string;
    end_time: string;
    courts: { name: string } | null;
  }>;
  const expenses = (expensesRes.data ?? []) as Array<{ amount: number }>;
  const courtList = (courtsRes.data ?? []) as Array<{ id: string; name: string }>;

  // Every figure below is a sum over one of those lists. Each list is
  // capped by the proxy, and a capped sum is a wrong number that looks
  // right — "Pendapatan kotor Rp0" is indistinguishable from "Rp0 of the
  // rows we happened to fetch". So the report says which of its inputs
  // were shortened instead of presenting a partial total as final.
  const cappedBy = {
    pembayaran: paymentsRes.truncated,
    booking: bookingsRes.truncated,
    pengeluaran: expensesRes.truncated,
  };
  const capped = Object.entries(cappedBy)
    .filter(([, wasCapped]) => wasCapped)
    .map(([name]) => name);
  // Real COGS + top products live on the Kantin detail page, which fetches
  // its own sales. This page covers court money only.

  // Totals
  let cash = 0;
  let qris = 0;
  for (const p of payments) {
    if (p.method === "qris") qris += Number(p.amount);
    else cash += Number(p.amount);
  }
  const gross = cash + qris;
  const expenseTotal = expenses.reduce((a, b) => a + Number(b.amount), 0);

  // Net is court money only: kantin has its own Omzet/Modal/Laba on the
  // Kantin detail page, so mixing it in here would double-report it across
  // the two pages.
  const net = gross - expenseTotal;

  // Daily revenue (WIB)
  const daily = new Map<string, number>();
  for (const p of payments) {
    const d = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
    }).format(new Date(p.paid_at));
    daily.set(d, (daily.get(d) ?? 0) + Number(p.amount));
  }
  const maxDay = Math.max(1, ...daily.values());
  const days = Array.from({ length: nDays }, (_, i) => {
    const iso = `${month}-${String(i + 1).padStart(2, "0")}`;
    return { iso, day: i + 1, value: daily.get(iso) ?? 0 };
  });

  // Per-court utilization. Same shared formula as the dashboard: minutes,
  // never a made-up 16-hour fallback. When the operating window or the
  // court list is unknown, the percentage is null and the UI says "—".
  const occupancy = computeOccupancy({
    bookings,
    courtCount: courtList.length,
    openTime: pRule?.open_time,
    closeTime: pRule?.close_time,
    days: nDays,
  });
  const capacityPerCourt =
    occupancy.capacityHours === null || courtList.length === 0
      ? null
      : occupancy.capacityHours / courtList.length;
  const bookedHoursByCourt = new Map<string, number>();
  const hourTally = new Map<number, number>();
  for (const b of bookings) {
    const hrs = durationHours(b.start_time, b.end_time);
    if (hrs <= 0) continue;
    bookedHoursByCourt.set(
      b.court_id,
      (bookedHoursByCourt.get(b.court_id) ?? 0) + hrs
    );
    const startHour = Math.floor(minutesOf(b.start_time) / 60);
    hourTally.set(startHour, (hourTally.get(startHour) ?? 0) + 1);
  }
  const utilization = occupancy.percent;
  const peakHours = [...hourTally.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  // Every figure on this page comes from reads that used to fail silently.
  // `.neq("status", …)` in particular was serialised as a comma-joined
  // `status.neq` param, which the bookings handler rejects with 400 — so
  // utilisation, occupancy and peak hours rendered as a confident 0% or an
  // empty list with nothing to indicate a failure.
  const readError = firstError(
    paymentsRes,
    bookingsRes,
    expensesRes,
    courtsRes,
    pricingForMonth
  );
  if (readError) {
    return <DataUnavailable detail={readError} />;
  }

  return (
    <>
      {capped.length > 0 && (
        <p
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
        >
          Data {capped.join(", ")} untuk bulan ini melebihi batas tampilan, jadi angka di
          bawah hanya menghitung bagian yang terambil.
        </p>
      )}

      {/* Summary */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-500 dark:text-zinc-400">
              Pendapatan kotor
            </p>
            <p className="text-2xl font-black text-zinc-900 dark:text-zinc-50">{formatIDR(gross)}</p>
          </div>
          <div className="flex gap-1.5">
            <a
              href={`/api/reports/export?month=${month}`}
              className="manager-tap inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-bold text-zinc-600 dark:text-zinc-300 transition hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </a>
            <a
              href={`/api/reports/export?month=${month}&format=xlsx`}
              className="manager-tap inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-white transition hover:bg-emerald-600"
            >
              <Download className="h-3.5 w-3.5" /> Excel
            </a>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl bg-zinc-100 dark:bg-zinc-800 py-2">
            <p className="text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400">Lapangan</p>
            <p className="text-sm font-black text-zinc-900 dark:text-zinc-50">{formatIDR(gross)}</p>
          </div>
          <div className="rounded-xl bg-red-50 py-2">
            <p className="text-[10px] font-bold uppercase text-red-400">Beban</p>
            <p className="text-sm font-black text-red-500">−{formatIDR(expenseTotal)}</p>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2">
          <span className="text-xs font-bold uppercase tracking-wide text-emerald-600">
            Laba bersih
          </span>
          <span className="text-lg font-black text-emerald-700">{formatIDR(net)}</span>
        </div>
        <p className="mt-1 text-right text-[9px] font-medium text-zinc-500 dark:text-zinc-400">
          lapangan {formatIDR(gross)} − beban {formatIDR(expenseTotal)}
        </p>
      </div>

      {/* Utilization */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
            <TrendingUp className="h-4 w-4" /> Okupansi
          </h2>
          <span className="text-xs font-black text-zinc-600 dark:text-zinc-300">
            {utilization === null ? "—" : `${utilization}%`}
          </span>
        </div>
        {utilization === null && (
          <p className="mb-2 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            Jam operasional atau lapangan aktif belum diatur, jadi okupansi tidak
            bisa dihitung.
          </p>
        )}
        <ul className="space-y-2">
          {courtList.map((c) => {
            const hrs = bookedHoursByCourt.get(c.id) ?? 0;
            const pct = occupancyPercent(hrs, capacityPerCourt);
            return (
              <li key={c.id}>
                <div className="mb-0.5 flex justify-between text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                  <span className="flex items-center gap-1">
                    <Shuttlecock className="h-3 w-3" />
                    {c.name}
                  </span>
                  <span>
                    {formatHours(hrs)} jam · {pct === null ? "—" : `${pct}%`}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-700">
                  <div
                    className="h-full rounded-full bg-zinc-500 dark:bg-zinc-300"
                    style={{ width: `${pct ?? 0}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Peak hours */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
          <Flame className="h-4 w-4" /> Jam Terpopuler
        </h2>
        {peakHours.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Belum ada data bulan ini.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {peakHours.map(([h, count]) => (
              <span
                key={h}
                className="rounded-full bg-zinc-100 dark:bg-zinc-800 px-3 py-1.5 text-xs font-bold text-zinc-700 dark:text-zinc-200"
              >
                {String(h).padStart(2, "0")}.00 · {count}×
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Daily revenue */}
      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
          <Wallet className="h-4 w-4" /> Pendapatan Harian
        </h2>
        <div className="space-y-1">
          {days.map(({ iso, day, value }) => (
            <div key={iso} className="flex items-center gap-2">
              <span className="w-6 flex-shrink-0 text-right text-[10px] font-semibold text-zinc-500 dark:text-zinc-400">
                {day}
              </span>
              <div className="h-3.5 flex-1 overflow-hidden rounded-md bg-zinc-200 dark:bg-zinc-700">
                <div
                  className={`h-full rounded-md ${value > 0 ? "bg-emerald-400" : ""}`}
                  style={{ width: `${value > 0 ? (value / maxDay) * 100 : 0}%` }}
                />
              </div>
              <span className="w-20 flex-shrink-0 text-[10px] font-bold text-zinc-600 dark:text-zinc-300">
                {value > 0 ? formatIDR(value) : ""}
              </span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
