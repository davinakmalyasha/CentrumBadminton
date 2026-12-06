import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/app" }));

import { resolveTrail } from "../src/components/app/Breadcrumbs";

describe("breadcrumb trails for newly surfaced pages", () => {
  it("names /app/laporan/pembayaran under Laporan", () => {
    expect(resolveTrail("/app/laporan/pembayaran")).toEqual([
      { label: "Beranda", href: "/app" },
      { label: "Laporan", href: "/app/laporan" },
      { label: "Pembayaran" },
    ]);
  });

  it("names /app/pelanggan", () => {
    expect(resolveTrail("/app/pelanggan")).toEqual([
      { label: "Beranda", href: "/app" },
      { label: "Pelanggan" },
    ]);
  });
});
