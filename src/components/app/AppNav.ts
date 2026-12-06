import {
  Ban,
  BarChart3,
  Bot,
  CalendarDays,
  History,
  Home,
  Package,
  ClipboardList,
  Plus,
  Repeat,
  Settings,
  ShoppingBasket,
  Users,
  type LucideIcon,
} from "lucide-react";

/** Single source of truth for manager navigation. URL & label sama, hanya tampilan. */
export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  desc?: string;
  badge?: string;
  ownerOnly?: boolean;
};

export type NavSection = {
  title: string;
  items: NavItem[];
};

export const PRIMARY_NAV: NavItem[] = [
  { href: "/app", label: "Beranda", icon: Home, desc: "Ringkasan hari ini" },
  { href: "/app/jadwal", label: "Jadwal", icon: CalendarDays, desc: "Timeline lapangan" },
  { href: "/app/booking/baru", label: "Tambah Booking", icon: Plus, desc: "Menambah booking manual" },
  {
    href: "/app/series",
    label: "Member",
    icon: Repeat,
    desc: "Booking rutin",
    ownerOnly: true,
  },
  {
    href: "/app/pelanggan",
    label: "Pelanggan",
    icon: Users,
    desc: "Direktori & WhatsApp",
  },
  { href: "/app/kantin", label: "Kantin", icon: ShoppingBasket, desc: "Kasir & produk" },
  {
    href: "/app/ai",
    label: "AI Asisten",
    icon: Bot,
    desc: "Tanya data usaha",
    badge: "Pintar",
  },
];

export const OWNER_NAV: NavItem[] = [
  // Pembayaran merged into Laporan (Laporan → Pembayaran & Tagihan):
  // two money entries in the owner tier was one too many.
  { href: "/app/laporan", label: "Laporan", icon: BarChart3, desc: "Omzet & rekap" },
  { href: "/app/blokir", label: "Blokir", icon: Ban, desc: "Tutup slot lapangan" },
];

export const KANTIN_NAV: NavItem[] = [
  { href: "/app/kantin", label: "Kasir", icon: ShoppingBasket },
  {
    href: "/app/kantin/stok",
    label: "Stok",
    icon: Package,
    ownerOnly: true,
  },
  {
    href: "/app/kantin/produk",
    label: "Produk",
    icon: ClipboardList,
    ownerOnly: true,
  },
  { href: "/app/kantin/riwayat", label: "Riwayat", icon: History },
];

/** Kantin's own tab bar. Stok/Produk are owner-only endpoints. */
export function kantinSubnavItems(isOwner: boolean): NavItem[] {
  return KANTIN_NAV.filter((i) => !i.ownerOnly || isOwner);
}

export const SETTINGS_NAV: NavItem[] = [
  { href: "/app/pengaturan", label: "Pengaturan", icon: Settings, desc: "Lapangan, harga, staff" },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/app") return pathname === "/app";
  // Kantin parent stays active for its sub-pages.
  if (href === "/app/kantin")
    return pathname === "/app/kantin" || pathname.startsWith("/app/kantin/");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Drawer + desktop rail sections.
 *
 * Menu Utama is always first. The owner's tools are a second tier, not the way
 * into the app, and a drawer that opens on "Menu Owner" pushed the pages
 * people actually use — Beranda, Jadwal, Tambah Booking — below the fold.
 */
export function drawerSections(isOwner: boolean): NavSection[] {
  const primary = PRIMARY_NAV.filter((i) => !i.ownerOnly || isOwner);
  const sections: NavSection[] = [{ title: "Menu Utama", items: primary }];
  // SETTINGS_NAV is owner-only: its page calls requireOwnerPage. Showing it
  // in the staff drawer was a dead end — every tap redirected straight back
  // to Beranda.
  if (isOwner) {
    sections.push({ title: "Menu Owner", items: [...OWNER_NAV, ...SETTINGS_NAV] });
  }
  return sections;
}
