// Report-download relay tests.
//
// WHY THIS FILE EXISTS: the chat used to link straight at the Go proxy,
// which is a CROSS-origin download. For one, Chrome ignores
// Content-Disposition and names the file from the URL path — so a
// perfectly good "laporan-2026-10-01_2026-10-31-semua-8ab12cd3.xlsx"
// arrived in the Downloads folder as "<64-hex-token>.xlsx". Nothing in
// the code looked wrong and the file was a valid workbook, so this only
// showed up in a real browser.
//
// The fix is a same-origin relay. These tests pin the three things that
// make the relay safe and correct:
//   1. a malformed token is rejected WITHOUT touching the proxy, so the
//      route can never be used as an open relay to arbitrary backend
//      paths;
//   2. a well-formed token is forwarded and its filename is passed
//      through, because the same-origin hop is what makes the header
//      authoritative again;
//   3. a filename that does not match the shape the proxy mints is
//      replaced, so a header can never inject a second filename or a
//      path separator.

import { afterEach, describe, expect, it, vi } from "vitest";

// The export route calls next/server's connection() to opt out of
// prerendering; in unit tests the handler is invoked directly, outside
// a request scope, where connection() throws. Stub it to a no-op and
// keep the real NextResponse implementation.
vi.mock("next/server", async (importOriginal) => {
  const mod = await importOriginal<typeof import("next/server")>();
  return { ...mod, connection: vi.fn(async () => {}) };
});
import { GET } from "@/app/api/reports/download/[token]/route";
import { GET as exportGET } from "@/app/api/reports/export/route";

const VALID = "a".repeat(64);
const GOOD_NAME = "laporan-2026-10-01_2026-10-31-semua-bcab2a8e.xlsx";

let calls: string[] = [];

/** Stub the proxy with `headers`/`status`, recording the paths requested. */
function stubProxy(init: {
  status?: number;
  headers?: Record<string, string>;
  bytes?: Uint8Array;
}) {
  calls = [];
  const status = init.status ?? 200;
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(String(url));
    return new Response(
      init.bytes ? new Uint8Array(init.bytes) : JSON.stringify({ error: "x" }),
      { status, headers: init.headers ?? { "Content-Type": "application/json" } },
    );
  });
}

function get(token: string, requestInit?: RequestInit) {
  return GET(
    new Request(`http://localhost:3000/api/reports/download/${token}.xlsx`, requestInit),
    { params: Promise.resolve({ token }) },
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("token validation", () => {
  it("rejects a short token and never calls the proxy", async () => {
    stubProxy({ headers: { "Content-Disposition": `attachment; filename="${GOOD_NAME}"` } });
    const res = await get("abc123");
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("rejects non-hex characters", async () => {
    stubProxy({});
    const res = await get("Z".repeat(64));
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("rejects a 63-char token (off-by-one must not slip through)", async () => {
    stubProxy({});
    const res = await get("a".repeat(63));
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it("forwards a well-formed token to the proxy", async () => {
    stubProxy({
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${GOOD_NAME}"`,
      },
      bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
    });
    const res = await get(VALID);
    expect(res.status).toBe(200);
    expect(calls).toEqual([`http://localhost:8080/v1/reports/${VALID}.xlsx`]);
  });
});

describe("filename handling", () => {
  it("passes the proxy's filename through", async () => {
    stubProxy({
      headers: { "Content-Disposition": `attachment; filename="${GOOD_NAME}"` },
      bytes: new Uint8Array([0x50, 0x4b]),
    });
    const res = await get(VALID);
    expect(res.headers.get("Content-Disposition")).toBe(
      `attachment; filename="${GOOD_NAME}"`,
    );
  });

  it("replaces a filename that does not match the minted shape", async () => {
    stubProxy({
      headers: {
        "Content-Disposition": 'attachment; filename="../../etc/passwd"',
      },
      bytes: new Uint8Array([0x50, 0x4b]),
    });
    const res = await get(VALID);
    const cd = res.headers.get("Content-Disposition") ?? "";
    expect(cd).not.toContain("passwd");
    expect(cd).toContain("laporan-aaaaaaaa.xlsx");
  });

  it("falls back to a token-derived name when upstream sends no header", async () => {
    stubProxy({ bytes: new Uint8Array([0x50, 0x4b]) });
    const res = await get(VALID);
    expect(res.headers.get("Content-Disposition")).toBe(
      'attachment; filename="laporan-aaaaaaaa.xlsx"',
    );
  });
});

describe("response headers", () => {
  it("always serves the XLSX mime type and stays uncacheable", async () => {
    stubProxy({
      headers: { "Content-Disposition": `attachment; filename="${GOOD_NAME}"` },
      bytes: new Uint8Array([0x50, 0x4b]),
    });
    const res = await get(VALID);
    expect(res.headers.get("Content-Type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("forwards a Range request so large reports stay resumable", async () => {
    calls = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push(String(url));
      expect((init?.headers as Record<string, string>)?.Range).toBe("bytes=0-1023");
      return new Response(new Uint8Array([0x50, 0x4b]), {
        status: 206,
        headers: {
          "Content-Disposition": `attachment; filename="${GOOD_NAME}"`,
          "Content-Range": "bytes 0-1023/8046",
        },
      });
    });
    const res = await get(VALID, { headers: { Range: "bytes=0-1023" } });
    expect(res.status).toBe(206);
    expect(res.headers.get("Content-Range")).toBe("bytes 0-1023/8046");
  });
});

describe("failure modes", () => {
  it("maps an upstream 404 to 404 with a re-ask message", async () => {
    stubProxy({ status: 404 });
    const res = await get(VALID);
    expect(res.status).toBe(404);
    expect(((await res.json()) as { error: string }).error).toMatch(/kedaluwarsa/);
  });

  it("maps an upstream 500 to 502, not a fake report", async () => {
    stubProxy({ status: 500 });
    expect((await get(VALID)).status).toBe(502);
  });

  it("maps a network failure to 502", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("ECONNREFUSED");
    });
    expect((await get(VALID)).status).toBe(502);
  });
});

/* ------------------------------------------------------------------ */
/* /api/reports/export                                                 */
/* ------------------------------------------------------------------ */

type ExportStub = {
  role?: string;
  payments?: Array<Record<string, unknown>>;
  paymentsTruncated?: boolean;
  paymentsStatus?: number;
  bookings?: Array<Record<string, unknown>>;
  facilities?: Array<Record<string, unknown>>;
  sales?: Array<Record<string, unknown>>;
  items?: Array<Record<string, unknown>>;
  itemsStatus?: number;
};

let exportCalls: URL[] = [];

/** Stub the proxy endpoints the export route reads, recording every URL. */
function stubExportProxy(opts: ExportStub = {}) {
  exportCalls = [];
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const raw =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(raw);
    exportCalls.push(url);
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      });

    if (url.pathname === "/v1/auth/me") {
      return json({
        user: {
          id: "u-export",
          email: "owner@example.com",
          role: opts.role ?? "owner",
        },
      });
    }
    if (url.pathname.endsWith("/payments/")) {
      if (opts.paymentsStatus) return json({ error: "internal detail" }, opts.paymentsStatus);
      return json({
        items: opts.payments ?? [],
        truncated: opts.paymentsTruncated === true,
      });
    }
    if (url.pathname.endsWith("/bookings/")) {
      return json({ items: opts.bookings ?? [], truncated: false });
    }
    if (url.pathname.endsWith("/facilities/")) {
      return json({ items: opts.facilities ?? [], truncated: false });
    }
    if (url.pathname.includes("/kantin/sales/") && url.pathname.endsWith("/items")) {
      if (opts.itemsStatus) return json({ error: "items internal detail" }, opts.itemsStatus);
      return json({ items: opts.items ?? [], truncated: false });
    }
    if (url.pathname.endsWith("/kantin/sales/")) {
      return json({ items: opts.sales ?? [], truncated: false });
    }
    return json({ items: [] });
  });
}

function exportRequest(query: string) {
  return exportGET(new Request(`http://localhost:3000/api/reports/export?${query}`));
}

describe("export route: WIB daily range", () => {
  it("asks payments for the requested WIB day and the next calendar day", async () => {
    // The old calculation built next-day from a WIB-midnight Date and then
    // formatted it with toISOString(). On a UTC server that still produced
    // the SAME day, so payments received from === to and answered 400.
    stubExportProxy();

    const res = await exportRequest("date=2026-10-01&format=csv");

    expect(res.status).toBe(200);
    const payments = exportCalls.find((url) => url.pathname.endsWith("/payments/"));
    expect(payments?.searchParams.get("from")).toBe("2026-10-01");
    expect(payments?.searchParams.get("to")).toBe("2026-10-02");
    expect(payments?.searchParams.get("from")).not.toBe(payments?.searchParams.get("to"));
    expect(payments?.searchParams.get("limit")).toBe("1000");
  });
});

describe("export route: joined booking columns", () => {
  it("fills Tanggal Main and Lapangan from the shaped booking row", async () => {
    stubExportProxy({
      payments: [
        {
          id: "p-1",
          booking_id: "b-1",
          amount: 50000,
          method: "cash",
          paid_at: "2026-10-01T10:00:00+07:00",
        },
      ],
      bookings: [
        {
          id: "b-1",
          facility_id: "f-1",
          facility_name: "Lapangan A",
          date: "2026-10-01",
          start_time: "10:00",
          end_time: "11:00",
          customer_name: "Budi",
          customer_phone: "628123",
          status: "confirmed",
        },
      ],
      facilities: [{ id: "f-1", name: "Lapangan A" }],
    });

    const res = await exportRequest("date=2026-10-01");
    const text = await res.text();
    const row = text
      .replace(/^\uFEFF/, "")
      .split("\r\n")
      .find((line) => line.includes("Budi"));
    expect(row, "payment row must join to its booking").toBeDefined();
    const cells = row!.split(";");
    expect(cells[2]).toBe("2026-10-01"); // Tanggal Main
    expect(cells[6]).toBe("Lapangan A"); // Lapangan
  });
});

describe("export route: read failures", () => {
  it("returns 502 JSON when the payments read fails instead of a headers-only CSV", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubExportProxy({ paymentsStatus: 500 });

    const res = await exportRequest("date=2026-10-01");
    const body = (await res.json()) as { error: string };

    expect(res.status).toBe(502);
    expect(body.error).toMatch(/Ekspor dibatalkan/);
    // The proxy's internal message must not leak to the browser.
    expect(body.error).not.toContain("internal detail");
  });

  it("aborts a kantin export when one sale's items read fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    stubExportProxy({
      sales: [
        {
          id: "sale-1",
          total: 10000,
          method: "cash",
          created_at: "2026-10-01T10:00:00+07:00",
          customer_name: null,
        },
      ],
      itemsStatus: 500,
    });

    const res = await exportRequest("type=kantin&month=2026-10");
    expect(res.status).toBe(502);
    expect(res.headers.get("Content-Type")).toContain("application/json");
  });
});

describe("export route: owner-only and truncation", () => {
  it("returns 403 for a non-owner instead of an empty 200", async () => {
    stubExportProxy({ role: "pegawai" });

    const res = await exportRequest("month=2026-10");
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: string }).error).toMatch(/owner/i);
  });

  it("marks a truncated ledger with a visible warning row and header", async () => {
    stubExportProxy({
      payments: [
        {
          id: "p-1",
          booking_id: "b-1",
          amount: 50000,
          method: "cash",
          paid_at: "2026-10-01T10:00:00+07:00",
        },
      ],
      paymentsTruncated: true,
    });

    const res = await exportRequest("date=2026-10-01");
    const text = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get("X-Export-Partial")).toBe("true");
    expect(text).toContain("PERINGATAN");
    expect(text).toContain("partial data");
  });
});
