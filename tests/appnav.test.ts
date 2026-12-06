import { describe, expect, it } from "vitest";
import {
  drawerSections,
  kantinSubnavItems,
} from "../src/components/app/AppNav";

function hrefs(isOwner: boolean): string[] {
  return drawerSections(isOwner).flatMap((s) => s.items.map((i) => i.href));
}

describe("drawerSections", () => {
  it("hides owner-only primary items from pegawai", () => {
    expect(hrefs(false)).not.toContain("/app/series");
    expect(hrefs(false)).toContain("/app/kantin");
  });

  it("shows the Member entry to the owner", () => {
    expect(hrefs(true)).toContain("/app/series");
  });

  it("no longer lists pengeluaran as its own menu item", () => {
    expect(hrefs(true)).not.toContain("/app/pengeluaran");
    expect(hrefs(false)).not.toContain("/app/pengeluaran");
  });

  it("keeps pegawai away from every owner tier", () => {
    const pegawai = hrefs(false);
    expect(pegawai).not.toContain("/app/laporan");
    expect(pegawai).not.toContain("/app/pembayaran");
    expect(pegawai).not.toContain("/app/blokir");
    // /app/pengaturan calls requireOwnerPage; showing it to staff was a
    // dead end that redirected straight back to Beranda.
    expect(pegawai).not.toContain("/app/pengaturan");
  });

  it("keeps the staff customer directory reachable", () => {
    expect(hrefs(false)).toContain("/app/pelanggan");
  });

  it("puts money screens in the owner tier only", () => {
    const owner = hrefs(true);
    expect(owner).toContain("/app/laporan");
    // Pembayaran merged into Laporan — no second money menu entry.
    expect(owner).not.toContain("/app/pembayaran");
    expect(owner).toContain("/app/pengaturan");
    expect(owner).toContain("/app/pelanggan");
  });

  it("does not render an empty second section for pegawai", () => {
    expect(drawerSections(false)).toHaveLength(1);
    expect(drawerSections(false)[0].title).toBe("Menu Utama");
  });
});

describe("kantinSubnavItems", () => {
  it("hides Stok and Produk from pegawai", () => {
    const items = kantinSubnavItems(false).map((i) => i.href);
    expect(items).toEqual(["/app/kantin", "/app/kantin/riwayat"]);
  });

  it("shows all four tabs to the owner", () => {
    const items = kantinSubnavItems(true).map((i) => i.href);
    expect(items).toEqual([
      "/app/kantin",
      "/app/kantin/stok",
      "/app/kantin/produk",
      "/app/kantin/riwayat",
    ]);
  });
});
