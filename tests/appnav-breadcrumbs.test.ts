import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/app" }));

import { resolveTrail } from "../src/components/app/Breadcrumbs";

describe("breadcrumb trails for newly surfaced pages", () => {
  it("names /app/pembayaran", () => {
    expect(resolveTrail("/app/pembayaran")).toEqual([
      { label: "Beranda", href: "/app" },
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
