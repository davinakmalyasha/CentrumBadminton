import { describe, expect, it } from "vitest";
import {
  addDaysISO,
  buildSlots,
  computeOccupancy,
  computePrice,
  durationHours,
  formatDateID,
  formatHours,
  formatIDR,
  formatK,
  groupHours,
  minutesOf,
  minutesLeft,
  minutesToHHMM,
  minutesToLabel,
  isInPlay,
  occupancyPercent,
  pricingRuleFor,
  timeLabel,
  type PricingInfo,
} from "../src/lib/availability";

const pricing: PricingInfo = {
  openHour: 7,
  closeHour: 23,
  dayEndHour: 17,
  priceDay: 40000,
  priceEvening: 50000,
};

describe("formatIDR", () => {
  it("formats Indonesian rupiah", () => {
    expect(formatIDR(150000)).toBe("Rp150.000");
    expect(formatIDR(0)).toBe("Rp0");
  });
});

describe("formatK", () => {
  it("shortens clean thousands", () => {
    expect(formatK(40000)).toBe("40rb");
    expect(formatK(50000)).toBe("50rb");
    expect(formatK(55000)).toBe("55rb");
  });
  it("falls back to full format for non-thousands", () => {
    expect(formatK(12500)).toBe("Rp12.500");
    expect(formatK(0)).toBe("Rp0");
  });
});

describe("computePrice", () => {
  it("prices day slots at day rate", () => {
    expect(computePrice(pricing, 7, 10)).toBe(120000);
  });
  it("prices evening slots at evening rate", () => {
    expect(computePrice(pricing, 19, 21)).toBe(100000);
  });
  it("splits across the day/evening boundary", () => {
    // 16:00-18:00 = 1 day hour + 1 evening hour
    expect(computePrice(pricing, 16, 18)).toBe(90000);
  });
  it("returns 0 for empty range", () => {
    expect(computePrice(pricing, 9, 9)).toBe(0);
  });
});

describe("groupHours", () => {
  it("groups consecutive hours", () => {
    expect(groupHours([7, 8, 9])).toEqual([[7, 10]]);
  });
  it("splits gaps", () => {
    expect(groupHours([7, 8, 10, 11])).toEqual([
      [7, 9],
      [10, 12],
    ]);
  });
  it("handles single hour and unsorted input", () => {
    expect(groupHours([13])).toEqual([[13, 14]]);
    expect(groupHours([9, 7, 8])).toEqual([[7, 10]]);
  });
  it("returns empty for empty input", () => {
    expect(groupHours([])).toEqual([]);
  });
});

describe("minutesOf", () => {
  it("parses every shape a stored `time` shows up in", () => {
    expect(minutesOf("08:30:00")).toBe(510);
    expect(minutesOf("08:30")).toBe(510);
    expect(minutesOf("00:00:00")).toBe(0);
    expect(minutesOf("23:59")).toBe(1439);
    expect(minutesOf("9:05")).toBe(545); // unpadded hour
  });
  it("keeps the minutes — dropping them was the bug", () => {
    expect(minutesOf("20:30:00")).toBe(1230);
    expect(minutesOf("20:30:00")).not.toBe(minutesOf("20:00:00"));
    expect(minutesOf("08:30:00") - minutesOf("07:00:00")).toBe(90);
  });
  it("returns 0 for junk rather than NaN", () => {
    expect(minutesOf("")).toBe(0);
    expect(minutesOf("not a time")).toBe(0);
  });
});

describe("minutesToHHMM", () => {
  it("round-trips minutesOf", () => {
    expect(minutesToHHMM(510)).toBe("08:30");
    expect(minutesToHHMM(minutesOf("20:30:00"))).toBe("20:30");
    expect(minutesToHHMM(0)).toBe("00:00");
    expect(minutesToHHMM(1439)).toBe("23:59");
  });
  it("is what a +1 jam extend writes back", () => {
    // Regression: extend used to read end_hour only, so 20:30 + "1 jam"
    // wrote 21:00 and the customer got 30 of the 60 minutes they paid for.
    const end = minutesOf("20:30:00");
    expect(minutesToHHMM(end + 60)).toBe("21:30");
    expect(minutesToHHMM(end + 60)).not.toBe("21:00");
    // Whole-hour ends were always right; keep them right.
    expect(minutesToHHMM(minutesOf("19:00:00") + 60)).toBe("20:00");
  });
  it("clamps instead of emitting a time the API would refuse", () => {
    expect(minutesToHHMM(-30)).toBe("00:00");
    expect(minutesToHHMM(24 * 60)).toBe("23:59");
  });
});

describe("minutesToLabel / timeLabel", () => {
  it("renders the dot form the rest of the UI uses", () => {
    expect(minutesToLabel(510)).toBe("08.30");
    expect(timeLabel("20:30:00")).toBe("20.30");
    expect(timeLabel("19:00:00")).toBe("19.00");
    expect(timeLabel("07:30")).toBe("07.30");
  });
});

describe("durationHours", () => {
  it("keeps partial hours", () => {
    expect(durationHours("07:00:00", "07:30:00")).toBe(0.5);
    expect(durationHours("07:00:00", "09:00:00")).toBe(2);
  });
  it("never goes negative", () => {
    expect(durationHours("09:00:00", "07:00:00")).toBe(0);
  });
});

describe("formatHours", () => {
  it("uses an Indonesian decimal separator only when needed", () => {
    expect(formatHours(12)).toBe("12");
    expect(formatHours(12.5)).toBe("12,5");
    expect(formatHours(0)).toBe("0");
  });
});

describe("addDaysISO", () => {
  it("adds days across month boundary", () => {
    expect(addDaysISO("2026-01-31", 1)).toBe("2026-02-01");
  });
  it("adds days across year boundary", () => {
    expect(addDaysISO("2026-12-31", 1)).toBe("2027-01-01");
  });
  it("supports negative days", () => {
    expect(addDaysISO("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("buildSlots", () => {
  const futureDate = addDaysISO(new Date().toISOString().slice(0, 10), 14);

  it("creates one slot per operating hour", () => {
    const slots = buildSlots(pricing, [], "court-1", futureDate, "2000-01-01");
    expect(slots).toHaveLength(16); // 07..22
    expect(slots[0].hour).toBe(7);
    expect(slots[15].hour).toBe(22);
  });

  it("marks evening slots with evening price", () => {
    const slots = buildSlots(pricing, [], "court-1", futureDate, "2000-01-01");
    const h16 = slots.find((s) => s.hour === 16)!;
    const h17 = slots.find((s) => s.hour === 17)!;
    expect(h16.price).toBe(40000);
    expect(h16.isEvening).toBe(false);
    expect(h17.price).toBe(50000);
    expect(h17.isEvening).toBe(true);
  });

  it("marks booked intervals for the right court", () => {
    const busy = [
      { court_id: "court-1", start_time: "09:00:00", end_time: "10:00:00", kind: "booked" as const },
      { court_id: null, start_time: "12:00:00", end_time: "13:00:00", kind: "blocked" as const },
    ];
    const slots = buildSlots(pricing, busy, "court-1", futureDate, "2000-01-01");
    expect(slots.find((s) => s.hour === 9)!.status).toBe("booked");
    expect(slots.find((s) => s.hour === 12)!.status).toBe("blocked");
    expect(slots.find((s) => s.hour === 10)!.status).toBe("available");
  });

  it("all-court blocks hit every court", () => {
    const busy = [
      { court_id: null, start_time: "08:00:00", end_time: "09:00:00", kind: "blocked" as const },
    ];
    const a = buildSlots(pricing, busy, "court-a", futureDate, "2000-01-01");
    const b = buildSlots(pricing, busy, "court-b", futureDate, "2000-01-01");
    expect(a.find((s) => s.hour === 8)!.status).toBe("blocked");
    expect(b.find((s) => s.hour === 8)!.status).toBe("blocked");
  });
});

describe("isInPlay", () => {
  const start = "19:00:00";
  const end = "20:30:00";

  it("counts a confirmed or checked_in booking inside its window", () => {
    expect(isInPlay(start, end, "confirmed", 19 * 60 + 30)).toBe(true);
    expect(isInPlay(start, end, "checked_in", 20 * 60)).toBe(true);
  });

  it("never counts a pending hold, even inside its window", () => {
    // A WhatsApp hold locks the court but nobody is on it, and
    // releaseBooking only completes a checked_in booking.
    expect(isInPlay(start, end, "pending", 19 * 60 + 30)).toBe(false);
  });

  it("is false before the start and after the end", () => {
    expect(isInPlay(start, end, "confirmed", 18 * 60 + 59)).toBe(false);
    expect(isInPlay(start, end, "confirmed", 20 * 60 + 31)).toBe(false);
    expect(isInPlay(start, end, "checked_in", 23 * 60)).toBe(false);
  });

  it("treats start as inclusive and end as exclusive", () => {
    expect(isInPlay(start, end, "confirmed", 19 * 60)).toBe(true);
    expect(isInPlay(start, end, "confirmed", 20 * 60 + 30)).toBe(false);
  });

  it("ignores cancelled, no-show, completed and unknown statuses", () => {
    for (const s of ["cancelled", "no_show", "completed", "", "unknown"]) {
      expect(isInPlay(start, end, s, 19 * 60 + 30)).toBe(false);
    }
  });
});

describe("minutesLeft", () => {
  it("counts down to the end time and keeps the minutes", () => {
    expect(minutesLeft("20:30", 19 * 60 + 30)).toBe(60);
    expect(minutesLeft("20:30:00", 20 * 60 + 15)).toBe(15);
  });

  it("never goes negative once the slot is over", () => {
    expect(minutesLeft("20:30", 21 * 60)).toBe(0);
  });
});

describe("formatDateID", () => {
  it("renders an ISO date instead of the database string", () => {
    expect(formatDateID("2026-11-30")).toBe("30 Nov 2026");
    expect(formatDateID("2026-11-30")).not.toBe("2026-11-30");
  });
  it("leaves junk alone", () => {
    expect(formatDateID("not-a-date")).toBe("not-a-date");
  });
});

describe("occupancyPercent", () => {
  it("rounds the ratio", () => {
    expect(occupancyPercent(1, 32)).toBe(3);
    expect(occupancyPercent(0.75, 32)).toBe(2);
  });
  it("returns null instead of inventing a denominator", () => {
    expect(occupancyPercent(3, null)).toBeNull();
    expect(occupancyPercent(3, 0)).toBeNull();
  });
});

describe("computeOccupancy", () => {
  it("keeps minutes for both booked and sellable hours", () => {
    const result = computeOccupancy({
      bookings: [
        { start_time: "19:30:00", end_time: "20:15:00" },
        { start_time: "07:00:00", end_time: "08:00:00" },
      ],
      courtCount: 2,
      openTime: "07:00:00",
      closeTime: "23:00:00",
      days: 1,
    });
    expect(result.bookedHours).toBe(1.75);
    expect(result.capacityHours).toBe(32);
    expect(result.percent).toBe(5);
  });

  it("counts a half-hour booking as half an hour", () => {
    const result = computeOccupancy({
      bookings: [{ start_time: "07:00", end_time: "07:30" }],
      courtCount: 1,
      openTime: "07:00",
      closeTime: "23:00",
    });
    expect(result.bookedHours).toBe(0.5);
    expect(result.percent).toBe(3);
  });

  it("uses the period length for monthly capacity", () => {
    const result = computeOccupancy({
      bookings: [],
      courtCount: 2,
      openTime: "08:00",
      closeTime: "16:00",
      days: 3,
    });
    expect(result.capacityHours).toBe(48);
    expect(result.percent).toBe(0);
  });

  it("returns null capacity without hours or courts", () => {
    expect(
      computeOccupancy({
        bookings: [{ start_time: "09:00", end_time: "10:00" }],
        courtCount: 2,
        openTime: null,
        closeTime: null,
      })
    ).toEqual({ bookedHours: 1, capacityHours: null, percent: null });

    expect(
      computeOccupancy({
        bookings: [],
        courtCount: 0,
        openTime: "07:00",
        closeTime: "23:00",
      }).percent
    ).toBeNull();
  });
});

describe("pricingRuleFor", () => {
  const rules = [
    { valid_from: "2026-12-15", price_day: 60000 },
    { valid_from: "2026-10-01", price_day: 50000 },
    { valid_from: "2026-01-01", price_day: 40000 },
  ];

  it("ignores future rules when labelling the rule in force", () => {
    expect(pricingRuleFor(rules, "2026-11-30")?.price_day).toBe(50000);
  });

  it("picks the newest rule on or before the date", () => {
    expect(pricingRuleFor(rules, "2026-12-15")?.price_day).toBe(60000);
    expect(pricingRuleFor(rules, "2026-10-01")?.price_day).toBe(50000);
    expect(pricingRuleFor(rules, "2025-12-31")).toBeNull();
  });
});
