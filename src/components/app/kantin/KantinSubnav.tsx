"use client";

import Link from "next/link";
import { kantinSubnavItems } from "@/components/app/AppNav";
import { useRole } from "@/components/app/RoleContext";

/**
 * Kantin's own sub-navigation: Kasir · Stok · Produk · Riwayat.
 *
 * Items come from AppNav.KANTIN_NAV so labels and role rules stay in one
 * place. Stok and Produk hit owner-only endpoints; showing those tabs to a
 * pegawai produced a link that redirected straight back. Client component
 * reading role from context (resolved once by the layout): the tab bar
 * must never cost a server round trip — pages render it in their static
 * frame. An explicit isOwner prop still overrides for callers that
 * already know.
 */
export default function KantinSubnav({
  active,
  isOwner,
}: {
  active: string;
  /** Optional so pages that already know the role avoid a second RPC. */
  isOwner?: boolean;
}) {
  const { role } = useRole();
  const owner = isOwner ?? role === "owner";
  return (
    <nav className="flex gap-1" aria-label="Navigasi kantin">
      {kantinSubnavItems(owner).map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={active === i.href ? "page" : undefined}
          className={`manager-tap inline-flex min-h-[36px] flex-1 items-center justify-center rounded-xl px-3 text-[11px] font-bold whitespace-nowrap transition ${
            active === i.href
              ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              : "border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
