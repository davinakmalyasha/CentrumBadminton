import { connection, NextResponse } from "next/server";
import { buildXlsx, XLSX_MIME } from "@/lib/xlsx";
import { createClient, proxyFetch } from "@/lib/proxy/client";
import { monthEndExclusive, monthStart } from "@/lib/months";
import { ALL_BOOKING_STATUSES } from "@/lib/booking-status";
import { rateLimitDistributed } from "@/lib/ratelimit";
import { PROXY_PREFIX } from "@/lib/env";

// One page is enough for the overwhelming majority of venues, but the
// proxy caps every list and silently returns the first page when asked for
// more. Exports ask for 1,000 rows (the cap for aggregates/exports) and
// append a visible "partial data" note whenever a response fills that
// page — or the proxy says it truncated — so a capped ledger is never
// presented as a complete one.
const EXPORT_ROW_LIMIT = 1000;

/**
 * GET /api/reports/export?month=YYYY-MM[&type=kantin]
 * CSV/XLSX export of payments (or kantin sales) in the given month.
 * Financial exports are owner-only. Backed by the proxy connector (was
 * Supabase).
 */

const WIB_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" });
const WIB_TIME = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function esc(v: string | number | null | undefined): string {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  if (/[",;\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/**
 * Did the proxy shorten this list?
 *
 * The bookings and payments endpoints report `truncated` when the row cap
 * was hit. Without this check a month with more payments than the cap
 * exports as a shorter ledger that still looks legitimate.
 */
function truncated(res: unknown): boolean {
  return (res as { truncated?: boolean } | null)?.truncated === true;
}

/**
 * Did this read fill the page we asked for?
 *
 * Newer list endpoints report `truncated`, but several (courts, series,
 * older deployments) do not. In that case a result whose length equals the
 * requested limit is the only available signal, and treating it as complete
 * is how a capped export becomes a plausible-looking lie.
 */
function capped(res: unknown, rows: readonly unknown[]): boolean {
  return truncated(res) || rows.length >= EXPORT_ROW_LIMIT;
}

/** Days in the same YYYY-MM-DD calendar, without touching the local TZ. */
function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/**
 * A failed upstream read must abort the download.
 *
 * The route used to ignore `.error` and write a headers-only workbook,
 * which is indistinguishable from "this month had no transactions" and is
 * exactly the wrong impression for a financial record. Keep the client
 * message generic: the proxy's internal error text is logged server-side,
 * never returned to the browser.
 */
function upstreamError(part: string, error?: unknown): NextResponse {
  console.error(`[reports/export] ${part} read failed`, error);
  return NextResponse.json(
    { error: `Gagal memuat ${part} dari server. Ekspor dibatalkan; coba lagi.` },
    { status: 502 }
  );
}

/**
 * Visible evidence that the file is not the whole ledger.
 *
 * A response header alone is easy to miss after the browser saves the
 * file, so the note is also appended as rows. The wording is deliberately
 * blunt: the totals in this file may under-report.
 */
function rowsWithWarnings(
  rows: Array<Array<string | number>>,
  warnings: readonly string[]
): Array<Array<string | number>> {
  if (warnings.length === 0) return rows;
  return [
    ...rows,
    [""],
    ["PERINGATAN", "Data tidak lengkap (partial data)"],
    ...warnings.map((warning) => ["PERINGATAN", warning]),
  ];
}

function rowsOf<T>(result: unknown): T[] {
  const data = (result as { data?: unknown } | null)?.data;
  return Array.isArray(data) ? (data as T[]) : [];
}

function warningHeaders(warnings: readonly string[]): Record<string, string> {
  if (warnings.length === 0) return {};
  return {
    "X-Export-Partial": "true",
    "X-Export-Warnings": String(warnings.length),
  };
}

/**
 * Run async work over a list with a fixed concurrency window.
 *
 * Exporting Kantin sales needs one items request per sale. Sequential
 * requests made a 500-sale export take minutes; unbounded Promise.all
 * would hammer the proxy and trip its limiter. Four in flight keeps latency
 * reasonable without turning one export into a burst.
 */
async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const index = next++;
      if (index >= items.length) return;
      out[index] = await fn(items[index]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, () => worker())
  );
  return out;
}

/** Build an XLSX response in the same shape as the previous export path. */
async function xlsxResponse(
  headers: string[],
  rows: Array<Array<string | number>>,
  sheet: string,
  columnWidth: number,
  filename: string,
  warnings: readonly string[] = []
): Promise<NextResponse> {
  const bytes = await buildXlsx(headers, rowsWithWarnings(rows, warnings), sheet, columnWidth);
  return new NextResponse(new Blob([bytes], { type: XLSX_MIME }), {
    headers: {
      "Content-Type": XLSX_MIME,
      "Content-Disposition": `attachment; filename="${filename}"`,
      ...warningHeaders(warnings),
    },
  });
}

function csvResponse(
  filename: string,
  rows: Array<Array<string | number>>,
  warnings: readonly string[]
): NextResponse {
  const lines = rows.map((row) => row.map((value) => esc(value)).join(";"));
  return new NextResponse("\uFEFF" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      ...warningHeaders(warnings),
    },
  });
}

function day(iso: string | undefined | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : WIB_DAY.format(d);
}

function time(iso: string | undefined | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : WIB_TIME.format(d);
}

export async function GET(request: Request) {
  // Authenticated, per-user export: never prerender. Without this
  // opt-out, `next build` executes the handler during prerender and
  // fails in environments where NEXT_PUBLIC_PROXY_URL is not set
  // (e.g. Vercel Preview) — production builds silently passed only
  // because the variable happened to be present.
  await connection();
  const supabase = await createClient();
  const { data: authData } = await supabase.auth.getUser();
  const user = authData.user;
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!(await rateLimitDistributed(`report-export:${user.id}`, 10, 60_000)).ok) {
    return NextResponse.json(
      { error: "Terlalu banyak ekspor. Coba lagi sebentar." },
      { status: 429 }
    );
  }
  // Financial exports are owner-only, from the live /me role (same source
  // the report pages use). A pegawai used to be allowed through with their
  // own rows, but the buttons are hidden for staff now and the route must
  // not be a second, weaker entrance to the tenant's financial history.
  // Backend RequireOwner re-checks on the data reads regardless.
  if (user.role !== "owner") {
    return NextResponse.json(
      { error: "Ekspor laporan keuangan hanya untuk owner." },
      { status: 403 }
    );
  }
  const warnings: string[] = [];

  const url = new URL(request.url);
  const type = url.searchParams.get("type") === "kantin" ? "kantin" : "lapangan";
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  // Support daily / monthly / yearly via ?from=&to= or legacy ?month= / ?year= / ?date=
  let from: string;
  let to: string;
  let label: string;
  const fromParam = url.searchParams.get("from") ?? "";
  const toParam = url.searchParams.get("to") ?? "";
  const dateParam = url.searchParams.get("date") ?? "";
  const yearParam = url.searchParams.get("year") ?? "";
  const monthParam = url.searchParams.get("month") ?? "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromParam) && /^\d{4}-\d{2}-\d{2}$/.test(toParam)) {
    from = `${fromParam}T00:00:00+07:00`;
    to = `${toParam}T00:00:00+07:00`;
    label = `${fromParam}_to_${toParam}`;
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
    const d = dateParam;
    // The next WIB calendar day, computed from the Y-M-D parts. Deriving
    // it from `new Date(`${d}T00:00:00+07:00`)` and then calling
    // toISOString() depends on the SERVER's time zone: on a UTC host the
    // WIB midnight is the previous UTC evening, so "+1 day" still formatted
    // as `d` and the payments endpoint got from === to and answered 400.
    const next = addDaysISO(d, 1);
    from = `${d}T00:00:00+07:00`;
    to = `${next}T00:00:00+07:00`;
    label = d;
  } else if (/^\d{4}$/.test(yearParam)) {
    from = `${yearParam}-01-01T00:00:00+07:00`;
    to = `${Number(yearParam) + 1}-01-01T00:00:00+07:00`;
    label = yearParam;
  } else {
    const month = /^\d{4}-\d{2}$/.test(monthParam)
      ? monthParam
      : new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date()).slice(0, 7);
    from = `${monthStart(month)}T00:00:00+07:00`;
    to = `${monthEndExclusive(month)}T00:00:00+07:00`;
    label = month;
  }
  // A reversed or empty range is a bad request, not an empty report. The
  // payments endpoint rejects it (400), but checking here keeps the error
  // specific and stops the other reads from running pointlessly.
  if (from >= to) {
    return NextResponse.json(
      { error: "Rentang tanggal ekspor tidak valid (tanggal akhir harus setelah tanggal mulai)." },
      { status: 400 }
    );
  }

  if (type === "kantin") {
    // Proxy: kantin sales list + sale items (join in JS).
    // Push the month window server-side — the connector maps
    // created_at.gte/lt → ?from/&to for kantin_sales, so only the
    // requested rows cross the wire instead of the tenant's whole
    // history filtered in JS afterwards.
    const salesRes = await supabase
      .from("kantin_sales")
      .gte("created_at", from)
      .lt("created_at", to)
      .limit(EXPORT_ROW_LIMIT);
    if (salesRes.error) return upstreamError("penjualan kantin", salesRes.error);
    const sales = rowsOf<{
      id: string;
      total: number;
      method: string;
      created_at: string;
      customer_name: string | null;
      recorded_by?: string | null;
    }>(salesRes);
    if (capped(salesRes, sales)) {
      warnings.push(
        `Daftar penjualan kantin mencapai batas ${EXPORT_ROW_LIMIT} baris; file ini hanya memuat sebagian penjualan (partial data).`
      );
    }

    // Fetch sale items per sale via the items endpoint. Bounded
    // concurrency keeps a large export fast without bursting the proxy.
    // Every read is checked: the old catch turned a failed items request
    // into an empty item list, so the export silently dropped that sale's
    // lines instead of saying the data was unavailable.
    let itemsCapped = false;
    let allItems: Array<{
      sale_id: string;
      product_name: string;
      qty: number;
      unit_price: number;
    }>;
    try {
      allItems = (
        await mapLimit(sales, 4, async (s) => {
          const res = await proxyFetch<{
            items: Array<{ product_name: string; qty: number; unit_price: number }>;
            truncated?: boolean;
          }>(`${PROXY_PREFIX}/kantin/sales/${s.id}/items`, {
            query: { limit: String(EXPORT_ROW_LIMIT) },
          });
          const items = res.items ?? [];
          if (truncated(res) || items.length >= EXPORT_ROW_LIMIT) itemsCapped = true;
          return items.map((it) => ({
            sale_id: s.id,
            product_name: it.product_name,
            qty: it.qty,
            unit_price: it.unit_price,
          }));
        })
      ).flat();
    } catch (error) {
      return upstreamError("rincian penjualan kantin", error);
    }
    if (itemsCapped) {
      warnings.push(
        `Rincian item sebagian penjualan mencapai batas ${EXPORT_ROW_LIMIT} baris; subtotal di file bisa tidak lengkap (partial data).`
      );
    }

    const kHeaders = ["Tanggal", "Jam", "Metode", "Produk", "Qty", "Harga", "Subtotal", "Pembeli", "Dicatat"];
    const kRows: Array<Array<string | number>> = [];
    for (const s of sales) {
      const saleItems = allItems.filter((i) => i.sale_id === s.id);
      for (const it of saleItems) {
        kRows.push([
          day(s.created_at),
          time(s.created_at),
          s.method,
          String(it.product_name),
          it.qty,
          Number(it.unit_price),
          Number(it.unit_price) * Number(it.qty),
          String(s.customer_name ?? ""),
          String(s.recorded_by ?? ""),
        ]);
      }
    }

    if (format === "xlsx") {
      return xlsxResponse(kHeaders, kRows, "Kantin", 14, `kantin-${label}.xlsx`, warnings);
    }

    return csvResponse(
      `kantin-${label}.csv`,
      [kHeaders, ...rowsWithWarnings(kRows, warnings)],
      warnings
    );
  }

  // Lapangan: payments + bookings (join in JS). The window is pushed
  // to the proxy on payments (paid_at.gte/lt → ?from/&to) — the big
  // ledger — while bookings (small: per-court daily rows) are fetched
  // whole so the join can resolve payments that reference bookings
  // from adjacent days/prior months too. Both reads ask for up to
  // EXPORT_ROW_LIMIT rows and report a partial-data note if either fills.
  const payRes = await supabase
    .from("payments")
    .gte("paid_at", from)
    .lt("paid_at", to)
    .limit(EXPORT_ROW_LIMIT);
  if (payRes.error) return upstreamError("data pembayaran", payRes.error);
  const payments = rowsOf<{
    id: string;
    booking_id: string;
    amount: number;
    method: string;
    paid_at: string;
  }>(payRes);
  const inMonth = payments.filter((p) => {
    const t = new Date(p.paid_at).getTime();
    return t >= new Date(from).getTime() && t < new Date(to).getTime();
  });
  if (capped(payRes, payments)) {
    warnings.push(
      `Daftar pembayaran mencapai batas ${EXPORT_ROW_LIMIT} baris; file ini hanya memuat sebagian pembayaran (partial data).`
    );
  }

  // The join source has to cover every status, not just confirmed.
  //
  // This used to be an unfiltered `.limit(2000)`. Two things then went
  // wrong at once: the proxy defaults to status=confirmed when no status
  // param is sent, so completed, checked_in, pending, cancelled and
  // no_show bookings were all missing from the join; and the list is
  // ordered, so an arbitrary 2000-row page is not "the ledger". Either
  // way `bookings.find(x => x.id === p.booking_id)` missed, and the
  // exported row came out with a blank Tanggal Main, Jam, Pelanggan,
  // Telepon and Lapangan — an export that looks fine and is wrong.
  //
  // No date filter: a payment can settle a booking from an adjacent day
  // (booked late, paid at midnight), and the payments above are already
  // filtered to the requested window. Widening the booking side costs a few
  // rows and avoids blanking a legitimate row over a midnight boundary.
  const bkRes = await supabase
    .from("bookings")
    .in("status", ALL_BOOKING_STATUSES)
    .limit(EXPORT_ROW_LIMIT);
  if (bkRes.error) return upstreamError("data booking", bkRes.error);
  const bookings = rowsOf<{
    id: string;
    facility_id?: string;
    court_id?: string;
    customer_name: string;
    customer_phone: string | null;
    date?: string;
    booking_date?: string;
    start_time: string;
    end_time: string;
    facility_name?: string;
    courts?: { name?: string } | null;
  }>(bkRes);
  if (capped(bkRes, bookings)) {
    warnings.push(
      `Daftar booking mencapai batas ${EXPORT_ROW_LIMIT} baris; sebagian detail jadwal di file bisa kosong (partial data).`
    );
  }
  const facRes = await supabase.from("courts").limit(EXPORT_ROW_LIMIT);
  if (facRes.error) return upstreamError("daftar lapangan", facRes.error);
  const facilities = rowsOf<{ id: string; name: string }>(facRes);
  if (capped(facRes, facilities)) {
    warnings.push(
      `Daftar lapangan mencapai batas ${EXPORT_ROW_LIMIT} baris; sebagian nama lapangan bisa kosong (partial data).`
    );
  }
  // The bookings list already carries facility_name (the proxy JOINs
  // sports_facilities), so prefer it over a second lookup table. Looking
  // the court up by id against a list of ACTIVE courts returned "" for any
  // court that had since been paused — the export then dropped a column it
  // already had.
  const facName = (id: string) => facilities.find((f) => f.id === id)?.name ?? "";
  const bookingCourt = (b: (typeof bookings)[number] | undefined) =>
    String(
      b?.facility_name ??
        b?.courts?.name ??
        facName(b?.facility_id ?? b?.court_id ?? "")
    );
  const bookingDate = (b: (typeof bookings)[number] | undefined) =>
    String(b?.date ?? b?.booking_date ?? "");

  const lHeaders = ["Tanggal Bayar", "Metode", "Tanggal Main", "Jam", "Pelanggan", "Telepon", "Lapangan", "Nominal"];
  const lRows: Array<Array<string | number>> = [];
  for (const p of inMonth) {
    const b = bookings.find((x) => x.id === p.booking_id);
    lRows.push([
      day(p.paid_at),
      String(p.method),
      bookingDate(b),
      `${String(b?.start_time ?? "").slice(0, 5)}-${String(b?.end_time ?? "").slice(0, 5)}`,
      String(b?.customer_name ?? ""),
      String(b?.customer_phone ?? ""),
      bookingCourt(b),
      Number(p.amount),
    ]);
  }

  if (format === "xlsx") {
    // xlsxResponse applies the same formula-injection guard as the CSV
    // path (xlsxSafe). A customer named "=1+1" must not become a formula
    // when the workbook is opened.
    return xlsxResponse(
      lHeaders,
      lRows,
      "Laporan",
      16,
      `laporan-centrum-${label}.xlsx`,
      warnings
    );
  }

  return csvResponse(
    `laporan-centrum-${label}.csv`,
    [lHeaders, ...rowsWithWarnings(lRows, warnings)],
    warnings
  );
}
