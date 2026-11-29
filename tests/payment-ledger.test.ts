import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/proxy/client", () => ({ createClient: vi.fn() }));

import {
  outstandingAmount,
  paymentTotalsByBooking,
} from "../src/lib/guard";

describe("paymentTotalsByBooking", () => {
  it("counts a DP paid before the selected booking date", () => {
    // The window query includes yesterday's payment even though the booking
    // itself is today. Keying by booking id (not date) is what makes today's
    // outstanding balance correct.
    const totals = paymentTotalsByBooking([
      { booking_id: "booking-today", amount: 50000 },
    ]);
    expect(totals.get("booking-today")).toBe(50000);
    expect(outstandingAmount(100000, totals.get("booking-today") ?? 0)).toBe(50000);
  });

  it("sums every instalment for the same booking", () => {
    const totals = paymentTotalsByBooking([
      { booking_id: "b1", amount: "50000" },
      { booking_id: "b1", amount: 30000 },
      { booking_id: "b2", amount: 40000 },
    ]);
    expect(totals.get("b1")).toBe(80000);
    expect(totals.get("b2")).toBe(40000);
    expect(outstandingAmount(100000, totals.get("b1") ?? 0)).toBe(20000);
  });

  it("never offers a negative outstanding balance after overpayment", () => {
    expect(outstandingAmount(100000, 120000)).toBe(0);
    expect(outstandingAmount(100000, 100000)).toBe(0);
  });
});
