import { Suspense } from "react";
import Link from "next/link";
import { requireOwnerPage } from "@/lib/guard";
import { VISIBLE_ON_SCHEDULE } from "@/lib/booking-status";
import { addDaysISO, formatIDR, todayISO } from "@/lib/availability";
import { firstError } from "@/components/app/EmptyState";
import StatCard from "@/components/app/StatCard";
import { ValueBar } from "@/components/app/PageSkeleton";
import {
  Banknote,
  BarChart3,
  ChevronRight,
  History,
  Receipt,
  ShoppingBasket,
  Wallet,
} from "lucide-react";

export const metadata = { title: "Laporan · Centrum Manager" };

const BLOCKS = [
  {
    href: "/app/laporan/pembayaran",
    icon: Wallet,
    label: "Pembayaran & Tagihan",
    desc: "DP, pelunasan & tunggakan",
  },
  {
    href: "/app/laporan/keuangan",
    icon: BarChart3,
    label: "Keuangan",
    desc: "Omzet, beban & laba",
  },
  {
    href: "/app/laporan/riwayat",
    icon: History,
    label: "Riwayat Booking",
    desc: "Per booking: lapangan, jam, harga",
  },
  {
    href: "/app/laporan/kantin",
    icon: ShoppingBasket,
    label: "Kantin",
    desc: "Omzet, modal & laba",
  },
  {
    href: "/app/pengeluaran",
    icon: Receipt,
    label: "Pengeluaran",
    desc: "Biaya operasional",
  },
];

/**
 * Static frame first: heading + navigation blocks are pure UI and paint
 * instantly. Today's money glance is the only data on this page, so it
 * sits in a Suspense island whose fallback is the same two cards with
 * skeleton values.
 */
export default function LaporanHubPage() {
  // Laporan is a money surface. The drawer hides it from pegawai, and the
  // child pages call requireOwnerPage/requireStaffPage; this hub used to be
  // reachable directly by URL for any signed-in user. The guard itself now
  // runs inside GlanceCards (cached per request): the static frame below
  // must not wait on it — on a hard load the layout has already gated the
  // session, and the island redirects before any money data renders.
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Laporan
        </h1>
        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Omzet, riwayat booking, kantin, dan biaya operasional.
        </p>
      </div>

      <Suspense fallback={<GlanceFallback />}>
        <GlanceCards />
      </Suspense>

      <div className="grid gap-3 sm:grid-cols-2">
        {BLOCKS.map((b) => (
          <Link
            key={b.href}
            href={b.href}
            className="manager-tap group flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-600"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              <b.icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
                {b.label}
              </span>
              <span className="block truncate text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                {b.desc}
              </span>
            </span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-zinc-300 transition group-hover:translate-x-0.5 group-hover:text-zinc-600 dark:text-zinc-600 dark:group-hover:text-zinc-300"
              aria-hidden="true"
            />
          </Link>
        ))}
      </div>
    </div>
  );
}

/** Same two glance cards, real labels — only the values are bars. */
function GlanceFallback() {
  return (
    <div className="grid gap-3 sm:grid-cols-2" aria-busy="true">
      <StatCard
        icon={Banknote}
        label="Masuk hari ini"
        value={<ValueBar className="h-6 w-32" />}
        sub={<ValueBar className="h-3 w-48 max-w-full" />}
        href="/app/laporan/pembayaran"
      />
      <StatCard
        icon={Receipt}
        label="Belum lunas"
        value={<ValueBar className="h-6 w-36" />}
        sub={<ValueBar className="h-3 w-56 max-w-full" />}
        href="/app/laporan/pembayaran"
      />
    </div>
  );
}

async function GlanceCards() {
  // Today's money glance + the outstanding queue. This is the summary the
  // old standalone Pembayaran menu item opened with; the action surface
  // (record DP/pelunasan, delete payment) lives in Pembayaran & Tagihan.
  // If either read fails the strip is skipped rather than showing wrong
  // zeroes — the blocks below still describe where everything lives.
  const supabase = await requireOwnerPage();
  const today = todayISO();
  const tomorrow = addDaysISO(today, 1);
  const windowStart = addDaysISO(today, -60);
  const [paymentsRes, unpaidRes] = await Promise.all([
    supabase
      .from("payments")
      .select("amount,method")
      .gte("paid_at", `${today}T00:00:00+07:00`)
      .lt("paid_at", `${tomorrow}T00:00:00+07:00`),
    supabase
      .from("bookings")
      .select("id")
      .gte("booking_date", windowStart)
      .lt("booking_date", tomorrow)
      .in("status", VISIBLE_ON_SCHEDULE)
      .in("payment_status", ["unpaid", "partial"])
      .limit(1000),
  ]);
  const readError = firstError(paymentsRes, unpaidRes);
  if (readError) return null;
  const payments = (paymentsRes.data ?? []) as Array<{ amount: number; method: string }>;
  const cash = payments
    .filter((p) => p.method === "cash")
    .reduce((a, b) => a + Number(b.amount), 0);
  const qris = payments
    .filter((p) => p.method === "qris")
    .reduce((a, b) => a + Number(b.amount), 0);
  const unpaidCount = (unpaidRes.data ?? []).length;
  const unpaidLabel = unpaidRes.truncated ? "1000+" : String(unpaidCount);

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <StatCard
        icon={Banknote}
        label="Masuk hari ini"
        value={formatIDR(cash + qris)}
        sub={`Tunai ${formatIDR(cash)} · QRIS ${formatIDR(qris)} · ${payments.length} transaksi`}
        href="/app/laporan/pembayaran"
      />
      <StatCard
        icon={Receipt}
        label="Belum lunas"
        value={`${unpaidLabel} tagihan`}
        sub="60 hari terakhir — tap untuk menagih & mencatat DP/pelunasan"
        href="/app/laporan/pembayaran"
      />
    </div>
  );
}
