import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPricingRule,
  extendSeries,
  recordPayment,
} from "@/app/app/(protected)/actions";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
  rateLimitDistributed: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/ratelimit", () => ({
  rateLimitDistributed: mocks.rateLimitDistributed,
}));
vi.mock("@/lib/proxy/client", () => ({
  createClient: mocks.createClient,
  proxyFetch: vi.fn(async (path: string) => {
    if (String(path).includes("/payments/balance")) {
      return { price: 100000, paid: 0, outstanding: 100000, payment_status: "unpaid" };
    }
    throw new Error(`unexpected proxyFetch in test: ${path}`);
  }),
}));

type FakeResult = { data: unknown; error: null | { message: string; status?: number } };

/** Minimal thenable/chainable stand-in for the proxy QueryBuilder. */
function queryBuilder(result: FakeResult, onInsert?: (row: unknown) => void) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    neq: () => builder,
    gte: () => builder,
    lt: () => builder,
    in: () => builder,
    order: () => builder,
    limit: () => builder,
    maybeSingle: async () => result,
    single: async () => result,
    insert: async (row: unknown) => {
      onInsert?.(row);
      return result;
    },
    update: () => builder,
    delete: () => builder,
    then: (resolve: (value: FakeResult) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return builder;
}

function pricingForm(): FormData {
  const data = new FormData();
  data.set("valid_from", "2026-12-01");
  data.set("price_day", "50000");
  data.set("price_evening", "60000");
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rateLimitDistributed.mockResolvedValue({ ok: true });
});

describe("createPricingRule", () => {
  it("keeps the venue hours in force instead of resetting them to defaults", async () => {
    const inserted: Array<Record<string, unknown>> = [];
    mocks.createClient.mockResolvedValue({
      auth: {
        getUser: async () => ({ data: { user: { id: "owner-1", role: "owner" } } }),
      },
      rpc: vi.fn(async (name: string) => {
        if (name === "is_owner") return { data: true, error: null };
        return {
          data: [
            {
              open_time: "08:30:00",
              close_time: "22:15:00",
              day_end: "17:45:00",
              price_day: 40000,
              price_evening: 50000,
            },
          ],
          error: null,
        };
      }),
      from: vi.fn(() =>
        queryBuilder({ data: null, error: null }, (row) =>
          inserted.push(row as Record<string, unknown>)
        )
      ),
    });

    const state = await createPricingRule({ error: null }, pricingForm());

    expect(state.error).toBeNull();
    // Regression: these used to be the action's hard-coded 07:00/23:00/17:00,
    // so adding next month's prices silently moved the venue's opening hours.
    expect(inserted[0]).toMatchObject({
      open_time: "08:30",
      close_time: "22:15",
      day_start: "08:30",
      day_end: "17:45",
      price_day: 50000,
      price_evening: 60000,
    });
  });
});

describe("recordPayment revalidation", () => {
  it("revalidates the payment history and finance reports", async () => {
    const fx = {
      auth: {
        getUser: async () => ({ data: { user: { id: "staff-1" } } }),
      },
      rpc: vi.fn(async () => ({ data: true, error: null })),
      from: vi.fn((table: string) => {
        if (table === "bookings") {
          return queryBuilder({
            data: { computed_price: 100000, override_price: null },
            error: null,
          });
        }
        if (table === "payments") {
          return queryBuilder({ data: [{ amount: 0 }], error: null });
        }
        return queryBuilder({ data: null, error: null });
      }),
    };
    mocks.createClient.mockResolvedValue(fx);

    const data = new FormData();
    data.set("booking_id", "booking-1");
    data.set("amount", "50000");
    data.set("method", "cash");

    const state = await recordPayment({ error: null }, data);

    expect(state.error).toBeNull();
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/laporan/riwayat");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/laporan/keuangan");
  });
});

describe("extendSeries", () => {
  it("reads booking_date and filters the series id when the connector drops it", async () => {
    const inserted: Array<Record<string, unknown>> = [];
    const series = {
      court_id: "court-1",
      customer_id: null,
      customer_name: "Member A",
      customer_phone: null,
      start_time: "19:00:00",
      end_time: "20:00:00",
      start_date: "2026-10-01",
      end_date: null,
      status: "active",
    };
    const readRows = [
      // Newer booking from another series: a dropped recurring_series_id
      // filter used to make this the extension base date.
      {
        booking_date: "2026-12-01",
        recurring_series_id: "another-series",
      },
      {
        booking_date: "2026-11-10",
        recurring_series_id: "series-1",
      },
      {
        booking_date: "2026-11-03",
        recurring_series_id: "series-1",
      },
    ];

    mocks.createClient.mockResolvedValue({
      auth: {
        getUser: async () => ({ data: { user: { id: "owner-1", role: "owner" } } }),
      },
      rpc: vi.fn(async (name: string) => {
        if (name === "is_owner") return { data: true, error: null };
        return {
          data: [
            {
              open_time: "19:00:00",
              close_time: "23:00:00",
              day_end: "17:00:00",
              price_day: 40000,
              price_evening: 50000,
            },
          ],
          error: null,
        };
      }),
      from: vi.fn((table: string) => {
        if (table === "recurring_series") {
          return queryBuilder({ data: series, error: null });
        }
        if (table === "bookings") {
          return {
            ...queryBuilder({ data: readRows, error: null }),
            insert: async (row: unknown) => {
              const rows = row as Array<Record<string, unknown>>;
              inserted.push(...rows);
              return { data: { created: rows.length }, error: null };
            },
          };
        }
        return queryBuilder({ data: null, error: null });
      }),
    });

    const form = new FormData();
    form.set("series_id", "series-1");

    const state = await extendSeries({ error: null }, form);

    expect(state.error).toBeNull();
    expect(inserted[0]?.booking_date).toBe("2026-11-17");
    // The other series' 2026-12-01 row must not be the base date.
    expect(inserted[0]?.booking_date).not.toBe("2026-12-08");
  });
});
