import { Suspense } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, RotateCcw } from "lucide-react";
import { createClient } from "@/lib/proxy/client";
import { VISIBLE_ON_SCHEDULE } from "@/lib/booking-status";
import {
  addDaysISO,
  formatIDR,
  minutesOf,
  timeLabel,
  todayISO,
  type PricingInfo,
  type PricingRule,
} from "@/lib/availability";
import type { Booking } from "@/lib/types";
import TimelineGrid, { type Block } from "@/components/app/TimelineGrid";
import ScheduleRealtime from "@/components/app/ScheduleRealtime";
import BookingActions from "@/components/app/BookingActions";
import { DataUnavailable, EmptyState, firstError } from "@/components/app/EmptyState";
import { ValueBar } from "@/components/app/PageSkeleton";

type Row = Booking & { courts: { name: string } | null };

/**
 * TimelineGrid works in whole-hour rows (its `Block` type has startHour /
 * endHour). Keep the exact stored times alongside for the agenda so a
 * 19:30–20:15 booking is labelled 19.30–20.15 even though the grid must
 * paint whole rows.
 */
type AgendaBlock = Block & { startTime: string; endTime: string };

export const metadata = { title: "Jadwal · Centrum Manager" };

const FALLBACK_PRICING: PricingInfo = {
  openHour: 7,
  closeHour: 23,
  dayEndHour: 17,
  priceDay: 40000,
  priceEvening: 50000,
};

/**
 * Static frame first: the date stepper + banners need only the URL's date,
 * so they paint instantly; courts/bookings/blocks arrive inside the
 * Suspense island, whose fallback is the timeline card with skeleton cells
 * (the cells are the data — the chrome around them is real).
 */
export default async function JadwalPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; created?: string }>;
}) {
  const sp = await searchParams;
  const today = todayISO();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;

  const dayLabel = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${date}T00:00:00+07:00`));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          href={`/app/jadwal?date=${addDaysISO(date, -1)}`}
          className="manager-tap flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          aria-label="Hari sebelumnya"
        >
          <ChevronLeft className="h-4 w-4" />
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
            {date === today ? "Hari Ini" : dayLabel}
          </h1>
          {date === today && (
            <p className="text-xs font-semibold capitalize text-zinc-500 dark:text-zinc-400">
              {dayLabel}
            </p>
          )}
        </div>
        <Link
          href={`/app/jadwal?date=${addDaysISO(date, 1)}`}
          className="manager-tap flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          aria-label="Hari berikutnya"
        >
          <ChevronRight className="h-4 w-4" />
        </Link>
      </div>

      {date !== today && (
        <div className="flex justify-center">
          <Link
            href={`/app/jadwal`}
            className="manager-tap inline-flex min-h-[40px] items-center gap-1 rounded-full border border-zinc-200 bg-white px-3 py-1 text-[11px] font-bold text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Kembali ke hari ini
          </Link>
        </div>
      )}

      {sp.created === "1" && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
          <Check className="mr-1 inline h-3.5 w-3.5" />
          Booking berhasil dibuat
        </div>
      )}

      <Suspense fallback={<TimelineFallback />}>
        <JadwalData date={date} />
      </Suspense>
    </div>
  );
}

/** Timeline card frame with skeleton cells — court/hour labels are data. */
function TimelineFallback() {
  return (
    <div
      aria-busy="true"
      className="overflow-hidden rounded-2xl border border-zinc-200 bg-white p-3 sm:p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="grid grid-cols-[2.5rem_repeat(4,1fr)] gap-2 pb-3">
        <div />
        {[0, 1, 2, 3].map((i) => (
          <ValueBar key={i} className="h-4 w-full" />
        ))}
      </div>
      <div className="space-y-2">
        {[0, 1, 2, 3, 4, 5, 6, 7].map((row) => (
          <div
            key={row}
            className="grid grid-cols-[2.5rem_repeat(4,1fr)] items-center gap-2"
          >
            <ValueBar className="h-3.5 w-full" />
            {[0, 1, 2, 3].map((col) => (
              <span
                key={col}
                className="h-9 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

async function JadwalData({ date }: { date: string }) {
  const supabase = await createClient();
  const [bookingsRes, blocksRes, courtsRes, pricingRes] = await Promise.all([
    supabase
      .from("bookings")
      .select("*, courts(name)")
      .eq("booking_date", date)
      .in("status", VISIBLE_ON_SCHEDULE)
      .order("start_time"),
    // Maintenance / private-event blocks — must be visible on the internal
    // timeline so staff don't book through a closed court.
    supabase.from("court_blocks").select("*").eq("block_date", date),
    supabase.from("courts").select("id,name").eq("is_active", true).order("sort_order"),
    supabase.rpc<PricingRule[]>("get_pricing_for", { p_date: date }),
  ]);

  const bookings = (bookingsRes.data ?? []) as Row[];
  const courtBlocks = (blocksRes.data ?? []) as Array<{
    id: string;
    court_id: string | null;
    start_time: string;
    end_time: string;
    reason: string;
  }>;
  const courts = (courtsRes.data ?? []) as Array<{ id: string; name: string }>;

  // A failed read used to be indistinguishable from "no bookings today",
  // because the data layer returned an empty list for every transport
  // error. Say so instead of rendering a confidently empty timeline.
  const readError = firstError(bookingsRes, blocksRes, courtsRes, pricingRes);

  const p = pricingRes.data?.[0];
  const pricing: PricingInfo = p
    ? {
        openHour: Math.floor(minutesOf(p.open_time) / 60),
        closeHour: Math.ceil(minutesOf(p.close_time) / 60),
        dayEndHour: minutesOf(p.day_end) / 60,
        priceDay: Number(p.price_day),
        priceEvening: Number(p.price_evening),
      }
    : FALLBACK_PRICING;

  const bookingBlocks: AgendaBlock[] = bookings.map((b) => {
    const startMin = minutesOf(b.start_time);
    const endMin = minutesOf(b.end_time);
    const startHour = Math.floor(startMin / 60);
    // A minute-precise booking still has to occupy at least one grid row, and
    // a 19:30 start belongs to the 19:00 row. The agenda below shows the
    // exact interval.
    return {
      id: b.id,
      courtId: b.court_id,
      startHour,
      endHour: Math.max(Math.ceil(endMin / 60), startHour + 1),
      startTime: b.start_time,
      endTime: b.end_time,
      label: b.customer_name,
      status: b.status,
      price: Number(b.override_price ?? b.computed_price),
    };
  });

  // null court_id = all courts → expand into a block per active court
  const blockBlocks: Block[] = courtBlocks.flatMap((cb) => {
    const targets = cb.court_id ? [cb.court_id] : courts.map((c) => c.id);
    const startHour = Math.floor(minutesOf(cb.start_time) / 60);
    const endMin = minutesOf(cb.end_time);
    return targets.map((cid) => ({
      id: `${cb.id}:${cid}`,
      courtId: cid,
      startHour,
      endHour: Math.max(Math.ceil(endMin / 60), startHour + 1),
      label: cb.reason || "Ditutup",
      status: "blocked",
      price: 0,
    }));
  });

  const blocks = [...bookingBlocks, ...blockBlocks];

  if (readError) {
    return <DataUnavailable detail={readError} />;
  }
  if (courts.length === 0) {
    return (
      <EmptyState
        title="Belum ada lapangan"
        body="Setiap lapangan ditampilkan sebagai satu kolom dan setiap jam sebagai satu baris. Tambahkan lapangan di Pengaturan, lalu booking akan muncul di sini sebagai blok berwarna."
        action={{ href: "/app/pengaturan", label: "Buka Pengaturan" }}
      />
    );
  }

  return (
    <>
      <ScheduleRealtime dateISO={date} />

      {bookingBlocks.length === 0 && (
        <p className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-center text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
          Belum ada booking di tanggal ini — semua jam kosong.{" "}
          <Link
            href="/app/booking/baru"
            className="font-bold text-zinc-800 underline dark:text-zinc-100"
          >
            Catat booking →
          </Link>
        </p>
      )}

      <TimelineGrid
        courts={courts}
        blocks={blocks}
        pricing={pricing}
        dateISO={date}
      />

      {bookingBlocks.length > 0 && (
        /* Agenda. Status actions live here because this is where staff
           look for tomorrow's provisional bookings — the Booking Baru
           form even tells them to confirm "dari tombol Confirm di
           jadwal", which did not exist until now. */
        <ul className="manager-stagger space-y-2">
          {[...bookingBlocks]
            .sort(
              (a, b) => minutesOf(a.startTime) - minutesOf(b.startTime)
            )
            .map((b) => (
              <li
                key={`agenda-${b.id}`}
                className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-xs font-bold text-zinc-900 dark:text-zinc-50">
                    {timeLabel(b.startTime)}–{timeLabel(b.endTime)}{" "}
                    <span className="ml-1 font-semibold text-zinc-500 dark:text-zinc-400">
                      {b.label}
                    </span>
                  </span>
                  <span className="flex-shrink-0 text-[11px] font-bold text-zinc-600 dark:text-zinc-300">
                    {formatIDR(b.price)}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <BookingActions bookingId={b.id} status={b.status} />
                </div>
              </li>
            ))}
        </ul>
      )}
    </>
  );
}
