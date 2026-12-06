import { Suspense } from "react";
import { createClient } from "@/lib/proxy/client";
import { getRole } from "@/lib/guard";
import { OCCUPIES_COURT, VISIBLE_ON_SCHEDULE } from "@/lib/booking-status";
import {
  addDaysISO,
  computeOccupancy,
  formatHours,
  formatIDR,
  todayISO,
  wibNowMinutes,
  type PricingRule,
} from "@/lib/availability";
import { summarizeSales } from "@/lib/kantin";
import { DataUnavailable, firstError } from "@/components/app/EmptyState";
import type { Booking } from "@/lib/types";
import {
  BarChart3,
  CalendarDays,
  Clock,
  Plus,
  Receipt,
  ShoppingBasket,
  Timer,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import Shuttlecock from "@/components/icons/Shuttlecock";
import StatCard from "@/components/app/StatCard";
import LapanganTerpakai from "@/components/app/LapanganTerpakai";
import DailyReportNudge from "@/components/app/DailyReportNudge";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "Dashboard · Centrum Manager" };

type Row = Booking & { courts: { name: string } | null };

/**
 * Static frame first: heading + quick actions render synchronously (role
 * is the only await, one fast RPC), and every number arrives inside the
 * Suspense island below, whose fallback is the same cards with real labels
 * and skeleton values. Navigating here never grey-blocks the whole UI.
 */
export default async function DashboardPage() {
  const role = await getRole();
  const isOwner = role === "owner";
  const today = todayISO();

  const heading = (
    <h1 className="flex flex-wrap items-baseline gap-2 text-lg font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
      Hari Ini{" "}
      <span className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">
        {new Intl.DateTimeFormat("id-ID", {
          weekday: "long",
          day: "numeric",
          month: "short",
          timeZone: "Asia/Jakarta",
        }).format(new Date(`${today}T00:00:00+07:00`))}
      </span>
    </h1>
  );

  return (
    <div className="manager-rise space-y-5">
      {heading}

      {/* Quick actions — the three things staff reach for most, without
          opening the drawer/rail first. Owner also gets Laporan. */}
      <div className="flex flex-wrap gap-2">
        <Link
          href="/app/booking/baru"
          className="manager-tap inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tambah Booking
        </Link>
        <Link
          href="/app/jadwal"
          prefetch="navigation"
          className="manager-tap inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-bold text-zinc-800 transition hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-600"
        >
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          Jadwal Hari Ini
        </Link>
        <Link
          href="/app/kantin"
          prefetch="navigation"
          className="manager-tap inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-bold text-zinc-800 transition hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-600"
        >
          <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
          Kasir Kantin
        </Link>
        {isOwner && (
          <Link
            href="/app/laporan"
            className="manager-tap inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-bold text-zinc-800 transition hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-600"
          >
            <BarChart3 className="h-4 w-4" aria-hidden="true" />
            Laporan
          </Link>
        )}
      </div>

      <Suspense fallback={<DashboardFallback isOwner={isOwner} />}>
        <DashboardData isOwner={isOwner} today={today} />
      </Suspense>
    </div>
  );
}

/** Same cards, real labels — only the values are bars. */
function DashboardFallback({ isOwner }: { isOwner: boolean }) {
  return (
    <>
      {isOwner ? (
        <StatCard
          icon={Wallet}
          label="Pendapatan"
          value={<ValueBar className="h-6 w-32" />}
          sub={<ValueBar className="h-3 w-64 max-w-full" />}
        />
      ) : (
        <div
          role="status"
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-[12px] font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          Tampilan staf — pendapatan dan kas kantin hanya terlihat oleh owner.
          Fokus hari ini: booking, okupansi, dan lapangan yang sedang dipakai.
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-5">
        <StatCard
          className="sm:col-span-2"
          icon={Shuttlecock}
          label="Booking hari ini"
          value={<ValueBar className="h-6 w-10" />}
          sub={<ValueBar className="h-3 w-32 max-w-full" />}
        />
        <div className="sm:col-span-3">
          <div className="flex h-full flex-col items-stretch gap-3 rounded-2xl border border-zinc-200 bg-white p-4 sm:flex-row sm:items-start sm:gap-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                <Timer className="h-4 w-4" aria-hidden="true" />
                Lapangan Terpakai
              </p>
              <p className="mt-1.5">
                <ValueBar className="h-6 w-16" />
              </p>
              <p className="mt-1.5">
                <ValueBar className="h-3 w-40 max-w-full" />
              </p>
            </div>
            <div className="min-w-0 flex-1 border-t border-zinc-200 pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-4 dark:border-zinc-800">
              <p className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold tracking-wide text-zinc-500 uppercase dark:text-zinc-400">
                <Clock className="h-4 w-4" aria-hidden="true" />
                Live Lapangan
              </p>
              <p className="mt-1.5">
                <ValueBar className="h-3 w-48 max-w-full" />
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard
          icon={Clock}
          label="Berikutnya"
          value={<ValueBar className="h-6 w-28" />}
          sub={<ValueBar className="h-3 w-36 max-w-full" />}
          href="/app/jadwal"
        />
        <StatCard
          icon={Receipt}
          label="Belum lunas hari ini"
          value={<ValueBar className="h-6 w-10" />}
          sub={<ValueBar className="h-3 w-40 max-w-full" />}
          href={isOwner ? "/app/laporan/pembayaran" : "/app/jadwal"}
        />
      </div>
    </>
  );
}

async function DashboardData({
  isOwner,
  today,
}: {
  isOwner: boolean;
  today: string;
}) {
  const supabase = await createClient();
  const tomorrow = addDaysISO(today, 1);

  // GET /payments is owner-only. A pegawai must not call it at all:
  // the failed read used to bubble into firstError() and replace the whole
  // dashboard with DataUnavailable. The revenue tiles are owner-only too,
  // so there is nothing for a pegawai to render from this endpoint.
  const paymentsPromise = isOwner
    ? supabase
        .from("payments")
        .select("amount,method")
        .gte("paid_at", `${today}T00:00:00+07:00`)
        .lt("paid_at", `${tomorrow}T00:00:00+07:00`)
    : Promise.resolve({
        data: [] as Array<{ amount: number; method: string }>,
        error: null,
        truncated: false,
      });
  const kantinPromise = isOwner
    ? supabase
        .from("kantin_sales")
        .select("total,voided_at")
        .gte("created_at", `${today}T00:00:00+07:00`)
        .lt("created_at", `${tomorrow}T00:00:00+07:00`)
        .limit(1000)
    : Promise.resolve({
        data: [] as Array<{ total: number; voided_at: string | null }>,
        error: null,
        truncated: false,
      });

  const [bookingsRes, paymentsRes, courtsRes, pricingRes, kantinRes, lowStockRes] =
    await Promise.all([
      supabase
        .from("bookings")
        .select("*, courts(name)")
        .eq("booking_date", today)
        .in("status", VISIBLE_ON_SCHEDULE)
        .order("start_time"),
      paymentsPromise,
      supabase.from("courts").select("id").eq("is_active", true),
      supabase.rpc<PricingRule[]>("get_pricing_for", { p_date: today }),
      kantinPromise,
      supabase
        .from("kantin_products")
        .select("name,stock,low_stock_threshold")
        .eq("track_stock", true)
        .order("name"),
    ]);

  // Every figure below is a sum or a count over one of these reads. The
  // data layer reports a failed read in `error` rather than quietly handing
  // back an empty list, and this page used to ignore it — an unreachable
  // proxy rendered a confident "Okupansi 0%", "Tidak ada lagi" and "Belum
  // ada booking hari ini", which is indistinguishable from a quiet Sunday.
  const readError = firstError(
    bookingsRes,
    paymentsRes,
    courtsRes,
    pricingRes,
    kantinRes,
    lowStockRes
  );
  if (readError) {
    return <DataUnavailable detail={readError} />;
  }

  // Each list is capped by the proxy. A capped sum is a wrong number that
  // looks right, so say which inputs were shortened instead of presenting a
  // partial total as final. Staff never load the money lists, so they are
  // not reported as capped.
  const capped = [
    bookingsRes.truncated ? "booking" : null,
    isOwner && paymentsRes.truncated ? "pembayaran" : null,
    isOwner &&
    (kantinRes.truncated || (kantinRes.data ?? []).length >= 1000)
      ? "kantin"
      : null,
  ].filter((name): name is string => name !== null);

  const bookings = (bookingsRes.data ?? []) as Row[];
  const payments = (paymentsRes.data ?? []) as Array<{
    amount: number;
    method: string;
  }>;

  // Revenue stats (owner only — the data is empty for a pegawai).
  const cash = payments
    .filter((x) => x.method === "cash")
    .reduce((a, b) => a + Number(b.amount), 0);
  const qris = payments
    .filter((x) => x.method === "qris")
    .reduce((a, b) => a + Number(b.amount), 0);

  // Kantin: revenue today + low-stock alert. Voided sales are refunded and
  // must not inflate the takings.
  const kantinToday = summarizeSales(
    (kantinRes.data ?? []) as Array<{ total: number; voided_at: string | null }>
  ).revenue;
  const lowStock = (
    (lowStockRes.data ?? []) as Array<{
      stock: number;
      low_stock_threshold: number;
      name: string;
    }>
  ).filter((p) => p.stock <= p.low_stock_threshold);

  // Booking status breakdown. The count is everything on the books today;
  // the sub-line composes every non-zero state that needs attention, so a
  // busy afternoon (2 waiting + 1 live + 3 done) reads as all three facts
  // instead of only the first one in a priority chain.
  const pendingCount = bookings.filter((b) => b.status === "pending").length;
  const liveCount = bookings.filter((b) => b.status === "checked_in").length;
  const completedCount = bookings.filter((b) => b.status === "completed").length;
  const bookingSubParts = [
    pendingCount > 0 ? `${pendingCount} menunggu konfirmasi` : null,
    liveCount > 0 ? `${liveCount} sedang main` : null,
    completedCount > 0 ? `${completedCount} selesai` : null,
  ].filter((x): x is string => x !== null);
  const bookingSub =
    bookings.length === 0
      ? "Belum ada booking"
      : bookingSubParts.length > 0
        ? bookingSubParts.join(" · ")
        : "Semua sudah dikonfirmasi";

  // Quick-glance strip: what's next today, and what's still owed today.
  // unpaid/partial come from the payment_status the trigger maintains on
  // every booking row, so both roles can read this without the payments
  // ledger (owner-only at the proxy).
  const toMinutes = (t: string) => {
    const [h, m] = t.slice(0, 5).split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };
  const nowMin = wibNowMinutes();
  const nextBooking = bookings.find(
    (b) =>
      (b.status === "pending" || b.status === "confirmed") &&
      toMinutes(b.start_time) >= nowMin
  );
  const unpaidToday = bookings.filter((b) => b.payment_status === "unpaid").length;
  const partialToday = bookings.filter((b) => b.payment_status === "partial").length;

  // Occupancy, folded into the "Booking hari ini" tile below rather than
  // given its own card: both figures come from this one `bookings` array for
  // this one day, and a separate tile made the count and the ratio read as
  // unrelated numbers. OCCUPIES_COURT is exactly the set whose hours the
  // venue could not have sold to anyone else — a cancelled slot is free again
  // and a no-show never took the court — so it is the honest numerator.
  // The shared helper keeps minutes and returns a null percentage when the
  // operating window or court count is unknown.
  const occupiesCourt = bookings.filter((b) =>
    (OCCUPIES_COURT as readonly string[]).includes(b.status)
  );
  const courtCount = (courtsRes.data ?? []).length;
  const p = pricingRes.data?.[0];
  const occupancy = computeOccupancy({
    bookings: occupiesCourt,
    courtCount,
    openTime: p?.open_time,
    closeTime: p?.close_time,
    days: 1,
  });
  const capacityHours = occupancy.capacityHours;
  const occupancySub =
    capacityHours === null
      ? !p
        ? "jam operasional belum diatur"
        : courtCount === 0
          ? "belum ada lapangan aktif"
          : "jam operasional belum lengkap"
      : `${formatHours(occupancy.bookedHours)} dari ${formatHours(capacityHours)} jam terpakai`;
  const occupancyPercent = occupancy.percent;

  // The court panel decides which bookings are live from the clock in the
  // browser; this side only needs the day's hours, which are stable per render.
  const courtBookings = bookings.map((b) => ({
    id: b.id,
    courts: b.courts,
    customer_name: b.customer_name,
    start_time: b.start_time,
    end_time: b.end_time,
    status: b.status,
  }));

  return (
    <>
      {capped.length > 0 && (
        <p
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] font-semibold text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
        >
          Data {capped.join(", ")} hari ini mencapai atau melebihi batas tampilan, jadi
          angka di bawah hanya menghitung bagian yang terambil.
        </p>
      )}

      {/* Revenue keeps the full row: it is the number staff read first.
          It is owner-only because GET /payments is owner-only; for a
          pegawai this whole card is replaced by an operational summary
          rather than a failed read. */}
      {isOwner ? (
        <StatCard
          icon={Wallet}
          label="Pendapatan"
          value={formatIDR(cash + qris + kantinToday)}
          sub={`Lapangan ${formatIDR(cash + qris)} (tunai ${formatIDR(cash)} · QRIS ${formatIDR(qris)}) — Kantin ${formatIDR(kantinToday)}`}
        />
      ) : (
        <div
          role="status"
          className="rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-[12px] font-semibold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
        >
          Tampilan staf — pendapatan dan kas kantin hanya terlihat oleh owner.
          Fokus hari ini: booking, okupansi, dan lapangan yang sedang dipakai.
        </div>
      )}

      {/* 40 / 60. A booking count is one short number and reads fine in a
          narrow column; the court panel needs room for a court name, a
          customer and two buttons on every live row. */}
      <div className="grid gap-3 sm:grid-cols-5">
        <StatCard
          className="sm:col-span-2"
          icon={Shuttlecock}
          label="Booking hari ini"
          value={bookings.length}
          sub={bookingSub}
        />
        <div className="sm:col-span-3">
          <LapanganTerpakai
            bookings={courtBookings}
            percent={occupancyPercent}
            note={occupancySub}
          />
        </div>
      </div>

      {/* Next booking + today's unpaid — the two glanceable facts the
          revenue and occupancy cards don't answer. Both are links into
          the surface where the follow-up happens (Jadwal for ops,
          Pembayaran for collecting). */}
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard
          icon={Clock}
          label="Berikutnya"
          value={
            nextBooking
              ? `${String(nextBooking.start_time).slice(0, 5)} — ${nextBooking.courts?.name ?? "Lapangan"}`
              : "—"
          }
          sub={
            nextBooking
              ? nextBooking.customer_name
              : "Tidak ada booking lagi hari ini"
          }
          href="/app/jadwal"
        />
        <StatCard
          icon={Receipt}
          label="Belum lunas hari ini"
          value={unpaidToday + partialToday}
          sub={
            unpaidToday + partialToday === 0
              ? "Semua booking hari ini sudah lunas"
              : `${unpaidToday} belum bayar · ${partialToday} DP/an`
          }
          href={isOwner ? "/app/laporan/pembayaran" : "/app/jadwal"}
        />
      </div>

      {/* Low stock alert. The stock page is owner-only; staff get the
          cashier screen, which also shows the product's stock state. */}
      {lowStock.length > 0 && (
        <Link
          href={isOwner ? "/app/kantin/stok" : "/app/kantin"}
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 dark:border-amber-900/50 dark:bg-amber-950/40"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-500" aria-hidden="true" />
          <span className="text-xs font-semibold text-amber-700 dark:text-amber-200">
            Stok kantin menipis: <b>{lowStock.map((p) => p.name).join(", ")}</b>
          </span>
        </Link>
      )}

      {/* Daily closing nudge (after 20:00 WIB). Owner-only: the closing
          report generator lives in /app/laporan/keuangan and is gated there,
          so a pegawai tapping "Buat" would land on a page with no Generate
          button and no explanation. */}
      {isOwner && <DailyReportNudge />}
    </>
  );
}
