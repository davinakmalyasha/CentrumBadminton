import { Suspense } from "react";
import Link from "next/link";
import {
  outstandingAmount,
  paymentTotalsByBooking,
  requireOwnerPage,
} from "@/lib/guard";
import { DataUnavailable, EmptyState, firstError } from "@/components/app/EmptyState";
import { VISIBLE_ON_SCHEDULE } from "@/lib/booking-status";
import { addDaysISO, formatIDR, todayISO } from "@/lib/availability";
import type { Booking, PaymentStatus } from "@/lib/types";
import { Banknote, Check, ChevronLeft, ChevronRight, QrCode, Receipt, User } from "lucide-react";
import PaymentForm from "@/components/app/PaymentForm";
import DeletePaymentButton from "@/components/app/DeletePaymentButton";
import { ValueBar } from "@/components/app/PageSkeleton";

const PAY_BADGE: Record<PaymentStatus, { label: string; dot: string; cls: string }> = {
  unpaid: {
    label: "Belum bayar",
    dot: "bg-red-500",
    cls: "bg-red-50 text-red-600 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/60",
  },
  partial: {
    label: "DP",
    dot: "bg-amber-400",
    cls: "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60",
  },
  paid: {
    label: "Lunas",
    dot: "bg-emerald-500",
    cls: "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60",
  },
};

function PaymentBadge({ status }: { status: PaymentStatus }) {
  const m = PAY_BADGE[status] ?? PAY_BADGE.unpaid;
  return (
    <span
      className={`inline-flex flex-shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${m.cls}`}
    >
      <span className={"inline-block h-2 w-2 rounded-full " + m.dot} />
      {m.label}
    </span>
  );
}

function methodLabel(method: string): string {
  if (method === "qris") return "QRIS";
  if (method === "cash") return "Tunai";
  return method.toUpperCase();
}

function formatBookingDate(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${iso}T00:00:00+07:00`));
}

export const metadata = { title: "Pembayaran · Centrum Manager" };

type BRow = Booking & { courts: { name: string } | null };
type PRow = {
  id: string;
  booking_id: string;
  amount: number;
  method: string;
  note: string | null;
  paid_at: string;
};

type Supabase = Awaited<ReturnType<typeof requireOwnerPage>>;

/**
 * Static frame first: heading + day stepper need only the URL's date.
 * The ledger (totals, invoices, history) arrives inside the Suspense
 * island; its fallback is the same dark total card and invoice rows with
 * real labels and skeleton values.
 */
export default async function PembayaranPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const sp = await searchParams;
  const today = todayISO();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const next = addDaysISO(date, 1);
  const windowStart = addDaysISO(date, -60);
  const dayLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${date}T00:00:00+07:00`));

  // /payments is owner-only at the proxy. The nav and breadcrumbs only
  // expose it to owners; this guard is the real boundary.
  const supabase = await requireOwnerPage();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Pembayaran
        </h1>
        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Catat DP dan pelunasan, lalu cocokkan kas harian.
        </p>
      </div>

      {/* Day stepper. `?date=` lets the history page deep-link to the
          invoice date it was looking at. */}
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/app/laporan/pembayaran?date=${addDaysISO(date, -1)}`}
          className="manager-tap flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          aria-label="Hari sebelumnya"
        >
          <ChevronLeft className="h-4 w-4" />
        </Link>
        <div className="text-center">
          <p className="text-sm font-black capitalize tracking-tight text-zinc-900 dark:text-zinc-50">
            {dayLabel}
          </p>
          {date === today && (
            <p className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Hari ini
            </p>
          )}
        </div>
        <Link
          href={`/app/laporan/pembayaran?date=${addDaysISO(date, 1)}`}
          className="manager-tap flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          aria-label="Hari berikutnya"
        >
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      <Suspense
        fallback={
          <PembayaranFallback
            totalLabel={date === today ? "Total masuk hari ini" : `Total masuk ${dayLabel}`}
          />
        }
      >
        <PembayaranData
          supabase={supabase}
          date={date}
          today={today}
          next={next}
          windowStart={windowStart}
          dayLabel={dayLabel}
        />
      </Suspense>
    </div>
  );
}

/** Dark total card + invoice rows: real labels, skeleton values. */
function PembayaranFallback({ totalLabel }: { totalLabel: string }) {
  return (
    <div aria-busy="true" className="space-y-5">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="rounded-2xl border border-zinc-900 bg-zinc-900 p-4 text-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50">
        <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
          {totalLabel}
        </p>
        <p className="mt-1">
          <ValueBar tone="dark" className="h-9 w-44" />
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-zinc-300">
          <span className="flex items-center gap-1">
            <Banknote className="h-3.5 w-3.5" /> Cash <ValueBar tone="dark" className="h-3.5 w-16" />
          </span>
          <span className="flex items-center gap-1">
            <QrCode className="h-3.5 w-3.5" /> QRIS <ValueBar tone="dark" className="h-3.5 w-16" />
          </span>
          <span className="ml-auto flex items-center gap-1">
            <Receipt className="h-3.5 w-3.5" /> <ValueBar tone="dark" className="h-3.5 w-20" />
          </span>
        </div>
      </div>

      <section>
        <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Tagihan Booking
        </h2>
        <ul className="space-y-2.5">
          {[0, 1].map((i) => (
            <li
              key={i}
              className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <ValueBar className="h-4 w-40 max-w-full" />
                  <p className="mt-1.5">
                    <ValueBar className="h-3 w-52 max-w-full" />
                  </p>
                </div>
                <ValueBar className="h-5 w-16 shrink-0 rounded-full" />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

async function PembayaranData({
  supabase,
  date,
  today,
  next,
  windowStart,
  dayLabel,
}: {
  supabase: Supabase;
  date: string;
  today: string;
  next: string;
  windowStart: string;
  dayLabel: string;
}) {
  const [bookingsRes, paymentsRes, unpaidRes, windowPaymentsRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("*, courts(name)")
      .eq("booking_date", date)
      .in("status", VISIBLE_ON_SCHEDULE)
      .order("start_time"),
    supabase
      .from("payments")
      .select("id,booking_id,amount,method,note,paid_at")
      .gte("paid_at", `${date}T00:00:00+07:00`)
      .lt("paid_at", `${next}T00:00:00+07:00`)
      .order("paid_at", { ascending: false }),
    // Everything still owed, regardless of date. The server filters by
    // payment_status; doing it in JS after a 100-row cap silently dropped
    // older unpaid invoices. 1000 leaves plenty of headroom for a venue
    // while still bounding the read; truncation is surfaced below.
    supabase
      .from("bookings")
      .select("*, courts(name)")
      .gte("booking_date", windowStart)
      .lt("booking_date", next)
      .in("status", VISIBLE_ON_SCHEDULE)
      .in("payment_status", ["unpaid", "partial"])
      .order("booking_date", { ascending: false })
      .limit(1000),
    // Lifetime paid totals for the same window. This must cover payments
    // made BEFORE the selected date: a DP paid yesterday for today's court
    // still reduces today's outstanding balance.
    supabase
      .from("payments")
      .select("booking_id,amount")
      .gte("paid_at", `${windowStart}T00:00:00+07:00`)
      .lt("paid_at", `${next}T00:00:00+07:00`)
      .limit(2000),
  ]);

  const bookings = (bookingsRes.data ?? []) as BRow[];
  const payments = (paymentsRes.data ?? []) as PRow[];
  const readError = firstError(bookingsRes, paymentsRes, unpaidRes, windowPaymentsRes);

  const capped = [
    bookingsRes.truncated ? "booking tanggal ini" : null,
    paymentsRes.truncated ? "pembayaran tanggal ini" : null,
    unpaidRes.truncated ? "tagihan belum lunas" : null,
    windowPaymentsRes.truncated ? "riwayat pembayaran 60 hari" : null,
  ].filter((x): x is string => x !== null);

  let cash = 0;
  let qris = 0;
  for (const p of payments) {
    const amt = Number(p.amount);
    if (p.method === "qris") qris += amt;
    else cash += amt;
  }

  // One ledger for every displayed booking. It is keyed by booking id, not
  // by the booking's date, so yesterday's DP is applied to today's invoice.
  const paidByBooking = paymentTotalsByBooking(
    (windowPaymentsRes.data ?? []) as Array<{ booking_id: string; amount: number }>
  );

  const outstandingOnly = ((unpaidRes.data ?? []) as BRow[]).filter(
    (b) =>
      b.booking_date !== date &&
      !bookings.some((x) => x.id === b.id) &&
      outstandingAmount(
        Number(b.override_price ?? b.computed_price),
        paidByBooking.get(b.id) ?? 0
      ) > 0
  );

  const bookingById = new Map(bookings.map((b) => [b.id, b]));

  // One row renderer, shared by today's list and the outstanding list.
  const renderBooking = (b: BRow, showDate: boolean) => {
    const price = Number(b.override_price ?? b.computed_price);
    const paid = paidByBooking.get(b.id) ?? 0;
    const outstanding = outstandingAmount(price, paid);
    return (
      <li
        key={b.id}
        className="rounded-2xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-black text-zinc-900 dark:text-zinc-50">
              <User className="mr-1 inline-block h-3.5 w-3.5 align-[-1px]" />
              {b.customer_name}
              {b.courts?.name ? (
                <span className="ml-2 rounded-md bg-zinc-200 px-1.5 py-0.5 align-middle text-[10px] font-bold text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
                  {b.courts.name}
                </span>
              ) : null}
            </p>
            <p className="mt-0.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              {showDate ? (
                <span className="text-amber-600 dark:text-amber-400">
                  {formatBookingDate(b.booking_date)} ·{" "}
                </span>
              ) : null}
              {String(b.start_time).slice(0, 5)}–{String(b.end_time).slice(0, 5)} ·{" "}
              {formatIDR(paid)} / {formatIDR(price)}
              {outstanding > 0 ? (
                <span className="ml-1 text-red-500">(sisa {formatIDR(outstanding)})</span>
              ) : null}
            </p>
          </div>
          <PaymentBadge status={b.payment_status} />
        </div>

        {outstanding > 0 && b.status !== "no_show" ? (
          <PaymentForm
            key={`pay-${b.id}-${outstanding}`}
            bookingId={b.id}
            outstanding={outstanding}
          />
        ) : null}

        {payments
          .filter((p) => p.booking_id === b.id)
          .map((p) => (
            <div
              key={p.id}
              className="mt-1.5 flex items-center justify-between rounded-lg bg-zinc-100 px-2.5 py-1.5 dark:bg-zinc-800"
            >
              <span className="text-[11px] font-bold text-emerald-700">
                <Check className="mr-1 inline h-3 w-3" />
                {methodLabel(p.method)} {formatIDR(Number(p.amount))}
                {" · "}
                <span className="font-medium text-zinc-500 dark:text-zinc-400">
                  {new Date(p.paid_at).toLocaleTimeString("id-ID", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Asia/Jakarta",
                  })}
                </span>
              </span>
              <DeletePaymentButton paymentId={p.id} />
            </div>
          ))}
      </li>
    );
  };

  if (readError) {
    return <DataUnavailable detail={readError} />;
  }

  return (
    <>
      {capped.length > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          Data dibatasi oleh server ({capped.join(" & ")}). Angka di bawah
          bisa kurang dari total sebenarnya — cek ulang sebelum menutup kas.
        </p>
      )}

      {/* Daily close summary */}
      <div className="rounded-2xl border border-zinc-900 bg-zinc-900 p-4 text-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50">
        <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
          {date === today ? "Total masuk hari ini" : `Total masuk ${dayLabel}`}
        </p>
        <p className="mt-1 text-3xl font-black tracking-tight text-white">
          {formatIDR(cash + qris)}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-zinc-300">
          <span className="flex items-center gap-1">
            <Banknote className="h-3.5 w-3.5" /> Cash {formatIDR(cash)}
          </span>
          <span className="flex items-center gap-1">
            <QrCode className="h-3.5 w-3.5" /> QRIS {formatIDR(qris)}
          </span>
          <span className="ml-auto flex items-center gap-1">
            <Receipt className="h-3.5 w-3.5" /> {payments.length} transaksi
          </span>
        </div>
      </div>

      {/* Older invoices still owed — the "Catat pembayaran" the nav
          promised. Reachable regardless of which day is selected. */}
      {outstandingOnly.length > 0 ? (
        <section>
          <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Belum lunas ({outstandingOnly.length})
          </h2>
          <p className="mb-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            Tagihan dari 60 hari terakhir yang masih kurang. Pilih tanggal
            lain di atas untuk melihat semuanya.
          </p>
          <ul className="space-y-2.5">{outstandingOnly.map((b) => renderBooking(b, true))}</ul>
        </section>
      ) : null}

      {/* Today's bookings */}
      <section>
        <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Tagihan Booking
        </h2>
        {bookings.length === 0 ? (
          <EmptyState
            title="Tidak ada booking pada tanggal ini"
            body="Pilih tanggal lain memakai tombol panah, atau catat booking baru dulu."
            action={{ href: "/app/booking/baru", label: "Catat booking" }}
          />
        ) : (
          <ul className="space-y-2.5">{bookings.map((b) => renderBooking(b, false))}</ul>
        )}
      </section>

      {/* All transactions today */}
      {payments.length > 0 && (
        <section>
          <h2 className="mb-2 text-sm font-extrabold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Riwayat Transaksi
          </h2>
          <ul className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
            {payments.map((p) => {
              const b = bookingById.get(p.booking_id);
              return (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-semibold text-zinc-800 dark:text-zinc-100"
                >
                  <span className="min-w-0 truncate">
                    {p.method === "qris" ? (
                      <QrCode className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                    ) : (
                      <Banknote className="mr-1 inline-block h-3.5 w-3.5 align-[-2px]" />
                    )}
                    {b?.customer_name ?? "—"}
                    {p.note ? (
                      <span className="block truncate text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                        {p.note}
                      </span>
                    ) : null}
                  </span>
                  <span className="flex-shrink-0">{formatIDR(Number(p.amount))}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
