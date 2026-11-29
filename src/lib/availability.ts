export interface BusyInterval {
  court_id: string | null; // null = all courts
  start_time: string; // "HH:MM:SS"
  end_time: string;
  kind: "booked" | "blocked";
}

export interface PricingInfo {
  openHour: number;
  closeHour: number;
  dayEndHour: number; // evening starts here
  priceDay: number;
  priceEvening: number;
}

/**
 * Pricing row as the backend returns it (times are "HH:MM:SS"), before
 * it is narrowed into {@link PricingInfo}.
 */
export interface PricingRule {
  open_time: string;
  close_time: string;
  day_end: string;
  price_day: number;
  price_evening: number;
}

export type SlotStatus = "available" | "booked" | "past" | "blocked";

export interface Slot {
  hour: number; // starting hour, e.g. 7 => 07:00-08:00
  status: SlotStatus;
  isEvening: boolean;
  price: number;
}

const WIB = "Asia/Jakarta";

/** Current wall-clock time in WIB as minutes since midnight */
export function wibNowMinutes(): number {
  const s = new Intl.DateTimeFormat("en-GB", {
    timeZone: WIB,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

/** Today's date in WIB as ISO string (YYYY-MM-DD) */
export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: WIB,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatIDR(n: number): string {
  return `Rp${n.toLocaleString("id-ID")}`;
}

/** Compact thousands label for tight slot chips: 40000 → "40rb" */
export function formatK(n: number): string {
  if (n > 0 && n % 1000 === 0) return `${n / 1000}rb`;
  return formatIDR(n);
}

export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, "0")}.00`;
}

/**
 * Parse a stored `time` into minutes since midnight. Accepts "HH:MM",
 * "HH:MM:SS" and unpadded "H:MM" — Postgres renders `time` as
 * "19:00:00" while the bookings API only accepts "19:00", so both shapes
 * show up on the same code path.
 *
 * Returns 0 for anything unparseable. Every call site guards the value
 * against `wibNowMinutes()` or a close time, so a bad parse degrades to
 * "already started" / "before close" rather than to a wrong price.
 *
 * This exists because every call site used to hand-roll
 * `Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))`, and several of
 * them dropped the minutes entirely — which is how a booking ending 08:30
 * was treated as finished at 08:00, and how a "tambah 1 jam" on a 20:30
 * booking wrote back 21:00 instead of 21:30.
 */
export function minutesOf(t: string): number {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t ?? ""));
  if (!m) return 0;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Minutes since midnight → the "HH:MM" the bookings API accepts. */
export function minutesToHHMM(min: number): string {
  const clamped = Math.max(0, Math.min(Math.round(min), 24 * 60 - 1));
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
}

/** Minutes since midnight → "HH.MM" for display. Matches {@link timeLabel}. */
export function minutesToLabel(min: number): string {
  return `${minutesToHHMM(min).replace(":", ".")}`;
}

/**
 * A stored `time` → "HH.MM" for display. Unlike {@link hourLabel}, which
 * takes a whole hour and always renders ".00", this keeps the minutes —
 * a 07:30 booking must not render as "07.00".
 */
export function timeLabel(t: string): string {
  return minutesToLabel(minutesOf(t));
}

/** Fractional hours between two stored times, floored at 0. */
export function durationHours(start: string, end: string): number {
  return Math.max(minutesOf(end) - minutesOf(start), 0) / 60;
}

/** Hours with an Indonesian decimal separator when needed: 12 → "12", 12.5 → "12,5". */
export function formatHours(h: number): string {
  return (Math.round(h * 10) / 10).toLocaleString("id-ID");
}

/** ISO date (YYYY-MM-DD) → "30 Nov 2026" for display. */
export function formatDateID(iso: string): string {
  const d = new Date(`${iso}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: WIB,
  }).format(d);
}

/**
 * Occupancy percentage, or null when capacity is unknown.
 *
 * Deliberately not `Math.max(capacity, 1)`: that turned "we could not tell"
 * into a plausible 0%/100% figure. Callers render "—" for null.
 */
export function occupancyPercent(
  bookedHours: number,
  capacityHours: number | null
): number | null {
  if (capacityHours === null || !Number.isFinite(capacityHours) || capacityHours <= 0) {
    return null;
  }
  return Math.round((Math.max(bookedHours, 0) / capacityHours) * 100);
}

export interface OccupancyInput {
  bookings: ReadonlyArray<{ start_time: string; end_time: string }>;
  /** Number of sellable courts for the period. */
  courtCount: number;
  /** Venue opening time ("HH:MM" or "HH:MM:SS"). */
  openTime?: string | null;
  /** Venue closing time ("HH:MM" or "HH:MM:SS"). */
  closeTime?: string | null;
  /** Days in the period; defaults to 1 (a single day). */
  days?: number;
}

export interface OccupancyResult {
  bookedHours: number;
  capacityHours: number | null;
  percent: number | null;
}

/**
 * The one occupancy formula: booked minutes over sellable court-minutes.
 *
 * Minutes (not `slice(0, 2)`) so a 19:30–20:15 booking counts as 0.75 hour,
 * and no invented operating window: without open/close times or active
 * courts the capacity is unknown and `percent` is null, not a made-up
 * 16-hour day.
 *
 * Only court bookings belong in `bookings`; court blocks are not sellable
 * capacity that was used, so no caller folds them in here.
 */
export function computeOccupancy({
  bookings,
  courtCount,
  openTime,
  closeTime,
  days = 1,
}: OccupancyInput): OccupancyResult {
  const bookedHours = bookings.reduce(
    (sum, b) => sum + durationHours(b.start_time, b.end_time),
    0
  );

  const openMin = minutesOf(String(openTime ?? ""));
  const closeMin = minutesOf(String(closeTime ?? ""));
  const dayMinutes = closeMin - openMin;
  const periodDays = Number.isFinite(days) && days > 0 ? days : 1;

  if (courtCount <= 0 || dayMinutes <= 0) {
    return { bookedHours, capacityHours: null, percent: null };
  }

  const capacityHours = (courtCount * dayMinutes * periodDays) / 60;
  return {
    bookedHours,
    capacityHours,
    percent: occupancyPercent(bookedHours, capacityHours),
  };
}

/**
 * The pricing rule in force on `dateISO` (latest valid_from on/before it).
 *
 * The settings page will use this to label the current rule: sorting
 * `valid_from` descending puts the newest FUTURE rule first, and that row
 * is not "Berlaku sekarang" until its date arrives.
 */
export function pricingRuleFor<T extends { valid_from: string }>(
  rules: ReadonlyArray<T>,
  dateISO: string
): T | null {
  let best: T | null = null;
  for (const rule of rules) {
    if (String(rule.valid_from) > dateISO) continue;
    if (!best || String(rule.valid_from) > String(best.valid_from)) best = rule;
  }
  return best;
}

/**
 * Is this booking on a court right now?
 *
 * Deliberately the same rule the dashboard's row highlight and its
 * "Kosongkan" button have to agree on, so a row can never claim to be live
 * while offering an action the server refuses:
 *
 * - `pending` is never in play. An unconfirmed WhatsApp hold locks the court,
 *   but nobody is on it, and `releaseBooking` only completes a `checked_in`.
 * - start is inclusive, end exclusive: at exactly `end_time` the slot is over.
 *
 * `nowMin` is passed in rather than read from the clock so this stays pure and
 * testable; pass `wibNowMinutes()` at the call site.
 */
export function isInPlay(
  start: string,
  end: string,
  status: string,
  nowMin: number
): boolean {
  if (status !== "confirmed" && status !== "checked_in") return false;
  return nowMin >= minutesOf(start) && nowMin < minutesOf(end);
}

/** Minutes left before `end`, floored at 0. Only meaningful when {@link isInPlay}. */
export function minutesLeft(end: string, nowMin: number): number {
  return Math.max(minutesOf(end) - nowMin, 0);
}

function overlaps(
  busyStart: string,
  busyEnd: string,
  slotStartH: number,
  slotEndH: number
): boolean {
  const bs = minutesOf(busyStart);
  const be = minutesOf(busyEnd);
  const ss = slotStartH * 60;
  const se = slotEndH * 60;
  return bs < se && be > ss;
}

/**
 * Compute hourly slots for one court on a given date.
 * `dateISO` must be the selected day; `isToday` enables past-slot marking.
 */
export function buildSlots(
  pricing: PricingInfo,
  busy: BusyInterval[],
  courtId: string,
  dateISO: string,
  todayStr: string
): Slot[] {
  const slots: Slot[] = [];
  const nowMin = wibNowMinutes();
  const isToday = dateISO === todayStr;

  for (let h = pricing.openHour; h < pricing.closeHour; h++) {
    const isEvening = h >= pricing.dayEndHour;

    let status: SlotStatus = "available";
    if (isToday && h * 60 <= nowMin) status = "past";

    if (status === "available") {
      const hit = busy.find(
        (b) =>
          (b.court_id === null || b.court_id === courtId) &&
          overlaps(b.start_time, b.end_time, h, h + 1)
      );
      if (hit) status = hit.kind === "booked" ? "booked" : "blocked";
    }

    slots.push({
      hour: h,
      status,
      isEvening,
      price: isEvening ? pricing.priceEvening : pricing.priceDay,
    });
  }
  return slots;
}

/** Group consecutive selected hours per court into readable ranges */
export function groupHours(hours: number[]): Array<[number, number]> {
  if (hours.length === 0) return [];
  const sorted = [...hours].sort((a, b) => a - b);
  const ranges: Array<[number, number]> = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (const h of sorted.slice(1)) {
    if (h === prev + 1) {
      prev = h;
      continue;
    }
    ranges.push([start, prev + 1]);
    start = h;
    prev = h;
  }
  ranges.push([start, prev + 1]);
  return ranges;
}

/** Sum hourly prices for [startH, endH) using day/evening boundary */
export function computePrice(
  pricing: { dayEndHour: number; priceDay: number; priceEvening: number },
  startH: number,
  endH: number
): number {
  let total = 0;
  for (let h = startH; h < endH; h++) {
    total += h >= pricing.dayEndHour ? pricing.priceEvening : pricing.priceDay;
  }
  return total;
}
