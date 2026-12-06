"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  BarChart3,
  CalendarDays,
  Clock,
  Plus,
  Receipt,
  ShoppingBasket,
  Timer,
  Wallet,
} from "lucide-react";
import Shuttlecock from "@/components/icons/Shuttlecock";
import StatCard from "@/components/app/StatCard";
import { ValueBar } from "@/components/app/PageSkeleton";
import { useRole } from "@/components/app/RoleContext";

/**
 * "Hari Ini" heading with the WIB date filled in after hydration. The
 * date must not be computed during SSR/prerender (Cache Components treats
 * clock reads there as unstable values), and the server-rendered shell
 * keeps the static "Hari Ini" text so the frame is never blocked on it.
 */
let cachedTodayLabel: string | null = null;
function todayWibLabel(): string {
  if (cachedTodayLabel === null) {
    const iso = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
    }).format(new Date());
    cachedTodayLabel = new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "short",
      timeZone: "Asia/Jakarta",
    }).format(new Date(`${iso}T00:00:00+07:00`));
  }
  return cachedTodayLabel;
}

export function TodayHeading() {
  // Server snapshot is "" (no clock read during prerender); the client
  // snapshot computes the WIB label once and caches it for the session.
  const label = useSyncExternalStore(
    () => () => {},
    todayWibLabel,
    () => ""
  );
  return (
    <h1 className="flex flex-wrap items-baseline gap-2 text-lg font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
      Hari Ini{" "}
      <span className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">
        {label}
      </span>
    </h1>
  );
}

/**
 * Beranda frame pieces that need the role. Reading it from RoleContext
 * (resolved once by the layout) keeps the page free of any await before
 * first paint — previously getRole() cost a backend round trip on every
 * navigation just to decide whether to render the Laporan button.
 */
export function QuickActions() {
  const { role } = useRole();
  const isOwner = role === "owner";
  return (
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
  );
}

/** Same cards, real labels — only the values are bars. Role-shaped. */
export function DashboardFallback() {
  const { role } = useRole();
  const isOwner = role === "owner";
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
