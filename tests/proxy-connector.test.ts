// Proxy connector contract tests.
//
// WHY THIS FILE MATTERS MOST: the connector is the only place the Go
// proxy's wire contract is expressed on the frontend. If a backend
// migration renames a field or drops a query param, everything else in
// the app still type-checks and still builds — the only signal is a
// blank table at runtime. These tests are the tripwire.
//
// They are pure: `fetch` is stubbed, no DB, no network. They also pin
// the three bugs that made the dashboard wrong in ways nobody could see
// from the code alone:
//
//   1. `.update()` returned `data: null`, so every status change
//      reported failure AFTER the proxy had already committed it.
//   2. `status` was accepted as a filter and then dropped, so every
//      bookings read came back `confirmed`-only — hiding pending
//      bookings from the schedule and from the payment list.
//   3. chained `.neq()` overwrote itself, so excluding two statuses
//      silently excluded only the last.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient, setSession, proxyAuth } from "@/lib/proxy/client";
import { proxyRegister } from "@/lib/proxy/register";
import {
  ALL_BOOKING_STATUSES,
  MUTABLE_BOOKING_STATUSES,
  OCCUPIES_COURT,
  VISIBLE_ON_SCHEDULE,
} from "@/lib/booking-status";
import { cookieJar, resetCookieJar } from "./setup";

type Captured = { url: string; method: string; body?: string; headers: Record<string, string> };

let captured: Captured[] = [];

/** Stub fetch, returning `body` as the JSON response and recording the call. */
function stubFetch(body: unknown, status = 200) {
  captured = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    captured.push({
      url: String(url),
      method: init?.method ?? "GET",
      body: typeof init?.body === "string" ? init.body : undefined,
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
    });
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
}

function lastQuery(): URLSearchParams {
  return new URL(captured[0].url).searchParams;
}

beforeEach(() => {
  resetCookieJar();
  captured = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("tenant route prefix", () => {
  it("uses the project-scoped prefix by default", async () => {
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("bookings").eq("date", "2026-09-30");

    expect(new URL(captured[0].url).pathname).toBe("/v1/p/centrum/bookings/");
  });

  it("keeps non-tenant endpoints on their original paths", async () => {
    stubFetch({ user: { id: "u-1", email: "owner@example.com" } });
    const supabase = await createClient();
    await supabase.auth.getUser();

    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/me");
  });
});

describe("query builder: status reaches the proxy", () => {
  it("sends an explicit status filter", async () => {
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("bookings").eq("date", "2026-09-30").eq("status", "pending");

    expect(lastQuery().get("status")).toBe("pending");
  });

  it("maps .in() to the proxy's CSV status param", async () => {
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("bookings").eq("date", "2026-09-30").in("status", VISIBLE_ON_SCHEDULE);

    expect(lastQuery().get("status")).toBe(VISIBLE_ON_SCHEDULE.join(","));
  });

  it("keeps the confirmed-only proxy default when no status is asked for", async () => {
    // The proxy defaults to status=confirmed. Omitting the param keeps
    // that behaviour for the call sites that rely on it, so this test
    // fails loudly if someone starts sending an implicit default.
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("bookings").eq("date", "2026-09-30");

    expect(lastQuery().has("status")).toBe(false);
  });

  it("sends a single-row lookup as ?id= instead of downloading the table", async () => {
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("bookings").eq("id", "b-123");

    expect(lastQuery().get("id")).toBe("b-123");
  });

  it("does not send a status filter alongside an id lookup", async () => {
    // The proxy defaults to status=confirmed when the param is absent, so
    // an id lookup that also carried `status=confirmed` would 200-with-no-
    // rows for a booking that is checked_in or completed — which is
    // exactly the row a caller re-reads after updating it.
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("bookings").eq("id", "b-123");

    expect(lastQuery().get("id")).toBe("b-123");
    expect(lastQuery().has("status")).toBe(false);
  });

  it("forwards recorded_by so a staff export can be scoped to its own rows", async () => {
    // The payment ledger export lets a staff member see only the money they
    // took. The scope has to reach the proxy as a query param, or the
    // export silently returns the whole tenant again.
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("payments").eq("recorded_by", "me");

    expect(lastQuery().get("recorded_by")).toBe("me");
  });

  it("forwards recorded_by for kantin sales too", async () => {
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("kantin_sales").eq("recorded_by", "me");

    expect(lastQuery().get("recorded_by")).toBe("me");
  });

  it("forwards a recurring_series_id filter", async () => {
    // Series extension reads the latest generated instance for one series.
    // The filter used to be accepted, applied client-side only, and dropped
    // from the request — so the proxy returned the tenant's newest bookings
    // and the "furthest instance" could belong to another member.
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("bookings").eq("recurring_series_id", "series-123");

    expect(lastQuery().get("recurring_series_id")).toBe("series-123");
  });

  it("forwards a phone filter", async () => {
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase.from("customers").eq("phone", "+628123");

    expect(lastQuery().get("phone")).toBe("+628123");
  });

  it("forwards .in(payment_status) as the proxy's CSV form", async () => {
    stubFetch({ items: [] });
    const supabase = await createClient();
    await supabase
      .from("bookings")
      .in("payment_status", ["unpaid", "partial"]);

    expect(lastQuery().get("payment_status")).toBe("unpaid,partial");
  });

  it("sends .not(col, 'is', null) as a client-side IS NOT NULL", async () => {
    // The proxy has no IS NOT NULL parameter. The old implementation
    // ignored the null value entirely, so every ordinary booking passed
    // through and the member page counted subscriptions against a capped
    // page of unrelated rows.
    const rows = [
      { id: "1", recurring_series_id: "s-1" },
      { id: "2", recurring_series_id: "" },
      { id: "3", recurring_series_id: null },
    ];
    stubFetch({ items: rows });
    const supabase = await createClient();
    const { data } = await supabase
      .from("bookings")
      .not("recurring_series_id", "is", null);

    expect((data as Array<{ id: string }>).map((r) => r.id)).toEqual(["1"]);
  });
});

describe("booking row shape", () => {
  it("keeps date and facility_name alongside the UI aliases", async () => {
    // shapeRow used to rename date → booking_date and delete date, and turn
    // facility_name into courts.name and delete it. The report export reads
    // b.date and b.facility_name directly, so "Tanggal Main" and "Lapangan"
    // came out blank on every exported payment row.
    stubFetch({
      items: [
        {
          id: "b-1",
          date: "2026-10-01",
          facility_id: "f-1",
          facility_name: "Lapangan A",
          price: 50000,
        },
      ],
    });
    const supabase = await createClient();
    const { data } = await supabase.from("bookings").eq("id", "b-1");
    const row = (data as Array<Record<string, unknown>>)[0];

    expect(row.date).toBe("2026-10-01");
    expect(row.booking_date).toBe("2026-10-01");
    expect(row.facility_name).toBe("Lapangan A");
    expect(row.courts).toEqual({ name: "Lapangan A" });
    expect(row.court_id).toBe("f-1");
  });
});

describe("query builder: client-side filtering still holds", () => {
  it("treats a CSV status list as membership, not equality", async () => {
    // The server-side param does the work on the proxy, but the
    // connector also re-filters locally. If that pass compared
    // equality against "pending,confirmed" it would drop every row.
    const rows = [
      { id: "1", status: "pending" },
      { id: "2", status: "confirmed" },
      { id: "3", status: "cancelled" },
    ];
    stubFetch({ items: rows });

    const supabase = await createClient();
    const { data } = await supabase
      .from("bookings")
      .in("status", VISIBLE_ON_SCHEDULE)
      .order("start_time");

    const ids = (data as { id: string }[]).map((r) => r.id);
    expect(ids).toEqual(["1", "2"]);
    expect(ids).not.toContain("3");
  });

  it("accumulates chained .neq() instead of keeping only the last", async () => {
    const rows = [
      { id: "1", status: "pending" },
      { id: "2", status: "cancelled" },
      { id: "3", status: "no_show" },
    ];
    stubFetch({ items: rows });

    const supabase = await createClient();
    const { data } = await supabase
      .from("bookings")
      .neq("status", "cancelled")
      .neq("status", "no_show");

    const ids = (data as { id: string }[]).map((r) => r.id);
    expect(ids).toEqual(["1"]);
  });
});

// single() and maybeSingle() were the same method returning rows[0] ?? null,
// so nothing ever reported "no row" or "too many rows" distinctly.
// A capped list and a complete one return the same shape and the same
// data type. `[]` is a legitimate empty result, so a summing caller
// cannot tell "Rp0 collected" from "Rp0 of the rows we fetched" unless
// the proxy says so.
describe("truncation is reported, not silent", () => {
  it("passes truncated: true through to the caller", async () => {
    stubFetch({ items: [{ id: "1" }], truncated: true });
    const supabase = await createClient();
    const res = await supabase.from("payments").gte("paid_at", "2026-09-01");

    expect(res.truncated).toBe(true);
  });

  it("is false for a complete list", async () => {
    stubFetch({ items: [{ id: "1" }], truncated: false });
    const supabase = await createClient();
    const res = await supabase.from("payments");

    expect(res.truncated).toBe(false);
  });

  it("is false when the proxy omits the field entirely", async () => {
    // Older or unrelated endpoints will not send it; absence must not be
    // read as "truncated", or every list looks capped.
    stubFetch({ items: [] });
    const supabase = await createClient();
    const res = await supabase.from("customers");

    expect(res.truncated).toBe(false);
  });

  it("treats a full requested page as partial when no flag is sent", async () => {
    // Courts and series do not report `truncated`. A response containing
    // exactly the requested limit is indistinguishable from a complete one
    // at the wire level, so the connector conservatively marks it partial
    // and the export adds a "partial data" note.
    stubFetch({ items: [{ id: "1" }, { id: "2" }] });
    const supabase = await createClient();
    const res = await supabase.from("payments").limit(2);

    expect(res.truncated).toBe(true);
  });

  it("does not mark a short page as truncated", async () => {
    stubFetch({ items: [{ id: "1" }] });
    const supabase = await createClient();
    const res = await supabase.from("payments").limit(2);

    expect(res.truncated).toBe(false);
  });
});

describe("single() and maybeSingle() keep Supabase's distinct contracts", () => {
  it(".single() errors when the row is missing", async () => {
    stubFetch({ items: [] });
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bookings")
      .eq("id", "nope")
      .single();

    // Previously data was null and error was null, so the caller's
    // "if (!data) return not found" branch still ran but any caller
    // checking error first saw success.
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });

  it(".maybeSingle() returns null with NO error when the row is missing", async () => {
    stubFetch({ items: [] });
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bookings")
      .eq("id", "nope")
      .maybeSingle();

    expect(data).toBeNull();
    expect(error).toBeNull();
  });

  it("both error when the filter matched more than one row", async () => {
    // The rows must carry the filtered column, because the shim also
    // re-applies eq client-side — a row without `phone` would be dropped
    // and the test would be asserting on zero rows, not two.
    const rows = [
      { id: "1", phone: "628" },
      { id: "2", phone: "628" },
    ];
    stubFetch({ items: rows });
    const supabase = await createClient();

    const strict = await supabase.from("bookings").eq("phone", "628").single();
    expect(strict.data).toBeNull();
    expect(strict.error?.message).toBe("Expected one row, got 2");

    stubFetch({ items: rows });
    const supabase2 = await createClient();
    const lenient = await supabase2
      .from("bookings")
      .eq("phone", "628")
      .maybeSingle();
    expect(lenient.data).toBeNull();
    expect(lenient.error?.message).toBe("Expected one row, got 2");
  });

  it("returns the single row with no error", async () => {
    stubFetch({ items: [{ id: "b-1" }] });
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bookings")
      .eq("id", "b-1")
      .single();

    expect(error).toBeNull();
    expect((data as { id: string }).id).toBe("b-1");
  });
});

describe("update returns the patched row", () => {
  it("returns a one-element array so .select() callers see success", async () => {
    stubFetch({ id: "b-123", status: "updated" });

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bookings")
      .update({ status: "confirmed" })
      .eq("id", "b-123");

    expect(error).toBeNull();
    // Before the fix this was always null, so the caller's
    // `!updated || updated.length === 0` guard reported failure for a
    // write the proxy had already committed.
    expect(Array.isArray(data)).toBe(true);
    expect((data as unknown[]).length).toBe(1);
  });

  it("surfaces the proxy's 404 as an error rather than a false success", async () => {
    stubFetch({ error: "not found" }, 404);

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("bookings")
      .update({ status: "confirmed" })
      .eq("id", "missing");

    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it("issues a PATCH to the single-resource path", async () => {
    stubFetch({ id: "b-9", status: "updated" });

    const supabase = await createClient();
    await supabase.from("bookings").update({ status: "completed" }).eq("id", "b-9");

    expect(captured[0].method).toBe("PATCH");
    expect(captured[0].url).toContain("/v1/p/centrum/bookings/b-9");
  });

  it("returns the row object for .update(...).select(...).single()", async () => {
    // Series pause reads `cancelled_bookings` off the confirmation. The
    // write path ignored singleMode and returned a one-element array, so
    // that property was always undefined and the message said "0 jadwal
    // dibatalkan" after the backend had actually released the slots.
    stubFetch({ id: "s-1", status: "paused", cancelled_bookings: 4 });

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("recurring_series")
      .update({ status: "paused" })
      .eq("id", "s-1")
      .select("id")
      .single();

    expect(error).toBeNull();
    expect(Array.isArray(data)).toBe(false);
    expect((data as { cancelled_bookings: number }).cancelled_bookings).toBe(4);
  });
});

describe("session cookie", () => {
  it("is httpOnly, SameSite=Lax and scoped to /", async () => {
    await setSession("tok-abc");
    const stored = cookieJar().get("proxy_session");

    expect(stored?.value).toBe("tok-abc");
    // Not httpOnly meant any script in the origin could read a
    // 7-day, role-scoped bearer token out of document.cookie.
    expect(stored?.opts?.httpOnly).toBe(true);
    expect(stored?.opts?.sameSite).toBe("lax");
    expect(stored?.opts?.path).toBe("/");
    expect(stored?.opts?.maxAge).toBe(60 * 60 * 24 * 7);
  });
});

describe("password + MFA login", () => {
  it("exchanges email/password for a session and sends the tenant id", async () => {
    stubFetch({ token: "session-token-123", user: { id: "u1", email: "owner@example.com", role: "owner" } });
    const supabase = await createClient();

    const result = await supabase.auth.signInWithPassword({
      email: "owner@example.com",
      password: "secret",
    });

    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ token: "session-token-123" });
    expect(cookieJar().get("proxy_session")?.value).toBe("session-token-123");
    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/login");
    expect(JSON.parse(captured[0].body ?? "{}")).toEqual({
      tenant_id: "centrum",
      email: "owner@example.com",
      password: "secret",
    });
    expect(captured[0].headers["x-session-token"]).toBeUndefined();
  });

  it("returns a challenge without creating a session when MFA is required", async () => {
    stubFetch({ mfaRequired: true, mfaToken: "challenge-123", expires_in: 300 });
    const supabase = await createClient();

    const result = await supabase.auth.signInWithPassword({
      email: "owner@example.com",
      password: "secret",
    });

    expect(result.error).toBeNull();
    expect(result.data).toEqual({ mfaRequired: true, mfaToken: "challenge-123", expires_in: 300 });
    expect(cookieJar().has("proxy_session")).toBe(false);
  });

  it("returns a bootstrap enrollment capability without creating a session", async () => {
    stubFetch({ mfaEnrollmentRequired: true, enrollmentToken: "start-token-123", expires_in: 300 });
    const supabase = await createClient();

    const result = await supabase.auth.signInWithPassword({
      email: "owner@example.com",
      password: "secret",
    });

    expect(result.error).toBeNull();
    expect(result.data).toEqual({
      mfaEnrollmentRequired: true,
      enrollmentToken: "start-token-123",
      expires_in: 300,
    });
    expect(cookieJar().has("proxy_session")).toBe(false);
  });

  it("accepts an optional bootstrap expiry", async () => {
    stubFetch({ mfaEnrollmentRequired: true, enrollmentToken: "start-token-123" });
    const supabase = await createClient();

    const result = await supabase.auth.signInWithPassword({
      email: "owner@example.com",
      password: "secret",
    });

    expect(result.data).toEqual({
      mfaEnrollmentRequired: true,
      enrollmentToken: "start-token-123",
    });
  });

  it("exchanges a one-time MFA challenge for a session without tenant or auth headers", async () => {
    stubFetch({ token: "session-token-123", user: { id: "u1", email: "owner@example.com" } });
    const supabase = await createClient();

    const result = await supabase.auth.verifyLoginMfa("challenge-123", "012345");

    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({ token: "session-token-123" });
    expect(cookieJar().get("proxy_session")?.value).toBe("session-token-123");
    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/login/mfa");
    expect(JSON.parse(captured[0].body ?? "{}")).toEqual({
      mfaToken: "challenge-123",
      code: "012345",
    });
    expect(captured[0].headers["x-session-token"]).toBeUndefined();
    expect(captured[0].headers["x-client-token"]).toBeUndefined();
  });

  it("preserves the 401 for a consumed or invalid challenge", async () => {
    stubFetch({ error: "invalid code" }, 401);
    const supabase = await createClient();

    const result = await supabase.auth.verifyLoginMfa("already-consumed", "000000");

    expect(result.data).toBeNull();
    expect(result.error).toMatchObject({ status: 401 });
    expect(cookieJar().has("proxy_session")).toBe(false);
  });
});

describe("MFA bootstrap endpoints", () => {
  it("starts enrollment with only X-MFA-Enrollment-Token and returns a verification token", async () => {
    await setSession("unrelated-staff-session");
    cookieJar().set("proxy_client_token", { value: "client-token" });
    stubFetch({
      secret: "ABCDEF",
      otpauth_uri: "otpauth://totp/AgentsProxy:owner@example.com?secret=ABCDEF",
      recovery_codes: ["aaaa-aaaa-aaaa-aaaa"],
      enrollmentToken: "verify-token-123",
    });
    const supabase = await createClient();

    const result = await supabase.auth.enrollMfaWithToken("start-token-123");

    expect(result.error).toBeNull();
    expect(result.data?.enrollmentToken).toBe("verify-token-123");
    expect(captured[0].method).toBe("POST");
    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/mfa/enroll");
    expect(captured[0].body).toBeUndefined();
    expect(captured[0].headers["x-mfa-enrollment-token"]).toBe("start-token-123");
    expect(captured[0].headers["x-session-token"]).toBeUndefined();
    expect(captured[0].headers["x-client-token"]).toBeUndefined();
  });

  it("verifies bootstrap enrollment with the verification capability and no session", async () => {
    stubFetch({ enabled: true });
    const supabase = await createClient();

    const result = await supabase.auth.verifyMfaEnrollmentWithToken("verify-token-123", "012345");

    expect(result).toEqual({ data: { enabled: true }, error: null });
    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/mfa/verify");
    expect(JSON.parse(captured[0].body ?? "{}")).toEqual({ code: "012345" });
    expect(captured[0].headers["x-mfa-enrollment-token"]).toBe("verify-token-123");
    expect(captured[0].headers["x-session-token"]).toBeUndefined();
  });

  it("preserves a 401 for an expired or consumed bootstrap capability", async () => {
    stubFetch({ error: "invalid or expired MFA enrollment capability" }, 401);
    const supabase = await createClient();

    const result = await supabase.auth.verifyMfaEnrollmentWithToken("consumed-token", "012345");

    expect(result.data).toBeNull();
    expect(result.error).toMatchObject({ status: 401 });
  });
});

describe("staff MFA endpoints", () => {
  it("reads status with X-Session-Token and never falls back to a client token", async () => {
    await setSession("staff-session-token");
    cookieJar().set("proxy_client_token", { value: "client-token" });
    stubFetch({ enabled: true, recovery_codes_remaining: 5 });
    const supabase = await createClient();

    await expect(supabase.auth.getMfaStatus()).resolves.toEqual({
      enabled: true,
      recovery_codes_remaining: 5,
    });

    expect(captured[0].method).toBe("GET");
    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/mfa/status");
    expect(captured[0].headers["x-session-token"]).toBe("staff-session-token");
    expect(captured[0].headers["x-client-token"]).toBeUndefined();
  });

  it("starts enrollment with an empty JSON object", async () => {
    await setSession("staff-session-token");
    stubFetch({
      secret: "ABCDEF",
      otpauth_uri: "otpauth://totp/AgentsProxy:owner@example.com?secret=ABCDEF",
      recovery_codes: ["aaaa-aaaa-aaaa-aaaa"],
    });
    const supabase = await createClient();

    const result = await supabase.auth.enrollMfa();

    expect(result.secret).toBe("ABCDEF");
    expect(captured[0].method).toBe("POST");
    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/mfa/enroll");
    expect(captured[0].body).toBe("{}");
    expect(captured[0].headers["x-session-token"]).toBe("staff-session-token");
    expect(captured[0].headers["x-mfa-enrollment-token"]).toBeUndefined();
    expect(result.enrollmentToken).toBeUndefined();
  });

  it("verifies enrollment with a six-digit code", async () => {
    await setSession("staff-session-token");
    stubFetch({ enabled: true });
    const supabase = await createClient();

    await expect(supabase.auth.verifyMfaEnrollment("012345")).resolves.toEqual({ enabled: true });

    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/mfa/verify");
    expect(JSON.parse(captured[0].body ?? "{}")).toEqual({ code: "012345" });
    expect(captured[0].headers["x-session-token"]).toBe("staff-session-token");
    expect(captured[0].headers["x-mfa-enrollment-token"]).toBeUndefined();
  });

  it("regenerates recovery codes with the current step-up code", async () => {
    await setSession("staff-session-token");
    stubFetch({ recovery_codes: ["bbbb-bbbb-bbbb-bbbb"] });
    const supabase = await createClient();

    await expect(
      supabase.auth.regenerateMfaRecoveryCodes("aaaa-aaaa-aaaa-aaaa")
    ).resolves.toEqual(["bbbb-bbbb-bbbb-bbbb"]);

    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/mfa/recovery-codes");
    expect(JSON.parse(captured[0].body ?? "{}")).toEqual({ code: "aaaa-aaaa-aaaa-aaaa" });
  });

  it("disables MFA with the current step-up code", async () => {
    await setSession("staff-session-token");
    stubFetch({ enabled: false });
    const supabase = await createClient();

    await expect(supabase.auth.disableMfa("654321")).resolves.toEqual({ enabled: false });

    expect(new URL(captured[0].url).pathname).toBe("/v1/auth/mfa/disable");
    expect(JSON.parse(captured[0].body ?? "{}")).toEqual({ code: "654321" });
  });

  it("refuses to call an MFA endpoint without a staff session", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const supabase = await createClient();

    await expect(supabase.auth.getMfaStatus()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("staff registration step-up", () => {
  it("omits code for an owner without MFA", async () => {
    await setSession("owner-session-token");
    stubFetch({ user: { id: "new-staff" } }, 201);

    const result = await proxyRegister({
      email: "staff@example.com",
      password: "secret123",
      full_name: "New Staff",
    });

    expect(result.error).toBeNull();
    expect(JSON.parse(captured[0].body ?? "{}")).toEqual({
      email: "staff@example.com",
      password: "secret123",
      full_name: "New Staff",
    });
    expect(captured[0].headers["x-session-token"]).toBe("owner-session-token");
  });

  it("sends the current TOTP or recovery code when provided", async () => {
    await setSession("owner-session-token");
    stubFetch({ user: { id: "new-staff" } }, 201);

    await proxyRegister({
      email: "staff@example.com",
      password: "secret123",
      full_name: "New Staff",
      code: "aaaa-aaaa-aaaa-aaaa",
    });

    expect(JSON.parse(captured[0].body ?? "{}")).toMatchObject({
      code: "aaaa-aaaa-aaaa-aaaa",
    });
    expect(captured[0].headers["x-session-token"]).toBe("owner-session-token");
  });

  it("never uses a client token for staff registration", async () => {
    cookieJar().set("proxy_client_token", { value: "client-token" });
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await proxyRegister({
      email: "staff@example.com",
      password: "secret123",
      full_name: "New Staff",
    });

    expect(result.error?.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("sign-out", () => {
  it("revokes the session server-side before clearing the cookie", async () => {
    await setSession("tok-abc");
    stubFetch({ status: "logged_out" });

    await proxyAuth.signOut();

    const logout = captured.find((c) => c.url.includes("/v1/auth/logout"));
    expect(logout, "signOut must call the proxy's revoke endpoint").toBeDefined();
    expect(logout?.method).toBe("POST");
    // Best-effort on failure, but when it succeeds it must be called.
    expect(cookieJar().has("proxy_session")).toBe(false);
  });

  it("still clears the cookie when the proxy is unreachable", async () => {
    await setSession("tok-abc");
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });

    await expect(proxyAuth.signOut()).resolves.toBeUndefined();
    expect(cookieJar().has("proxy_session")).toBe(false);
  });
});

describe("is_staff is a real check", () => {
  // The shim used to be `await cachedGetUser(); return { data: true }`:
  // the session was fetched and discarded, so every caller got "yes".
  // The payment-ledger export gated on this, which made the gate a
  // no-op. These tests pin the answer to the session that was resolved.
  it("is true for an owner session", async () => {
    stubFetch({ user: { id: "u1", email: "o@x.dev", role: "owner" } });
    const supabase = await createClient();
    const { data } = await supabase.rpc("is_staff");
    expect(data).toBe(true);
  });

  it("is true for a pegawai session", async () => {
    stubFetch({ user: { id: "u2", email: "p@x.dev", role: "pegawai" } });
    const supabase = await createClient();
    const { data } = await supabase.rpc("is_staff");
    expect(data).toBe(true);
  });

  it("is false when nobody is signed in", async () => {
    stubFetch({ user: null });
    const supabase = await createClient();
    const { data } = await supabase.rpc("is_staff");
    expect(data).toBe(false);
  });

  it("is false when /v1/auth/me omits the user entirely", async () => {
    // cachedGetUser passes `me.user` straight through, so a body with no
    // `user` key yields undefined rather than null. A `user !== null`
    // guard would have let this through.
    stubFetch({});
    const supabase = await createClient();
    const { data } = await supabase.rpc("is_staff");
    expect(data).toBe(false);
  });

  it("is false for an unknown role", async () => {
    stubFetch({ user: { id: "u3", email: "x@x.dev", role: "admin" } });
    const supabase = await createClient();
    const { data } = await supabase.rpc("is_staff");
    expect(data).toBe(false);
  });

  it("is false when the proxy is unreachable", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    const supabase = await createClient();
    const { data } = await supabase.rpc("is_staff");
    expect(data).toBe(false);
  });

  it("stays consistent with is_owner", async () => {
    stubFetch({ user: { id: "u1", email: "o@x.dev", role: "owner" } });
    const supabase = await createClient();
    const [owner, staff] = await Promise.all([
      supabase.rpc("is_owner"),
      supabase.rpc("is_staff"),
    ]);
    expect(owner.data).toBe(true);
    expect(staff.data).toBe(true);
  });
});

describe("booking status sets", () => {
  it("schedule view includes no_show but not cancelled", () => {
    // A cancelled slot is free again and must not paint the grid busy;
    // a no-show slot really was used and must stay visible.
    expect(VISIBLE_ON_SCHEDULE).toContain("no_show");
    expect(VISIBLE_ON_SCHEDULE).not.toContain("cancelled");
  });

  it("court occupancy excludes cancelled and no_show", () => {
    // Matches the DB exclusion constraint, which ignores those two so a
    // cancelled slot can be rebooked.
    expect(OCCUPIES_COURT).not.toContain("cancelled");
    expect(OCCUPIES_COURT).not.toContain("no_show");
  });

  it("mutable set covers every status a transition can start from", () => {
    for (const s of ["pending", "confirmed", "checked_in", "no_show"]) {
      expect(MUTABLE_BOOKING_STATUSES as readonly string[]).toContain(s);
    }
    // completed and cancelled are terminal.
    expect(MUTABLE_BOOKING_STATUSES as readonly string[]).not.toContain("completed");
    expect(MUTABLE_BOOKING_STATUSES as readonly string[]).not.toContain("cancelled");
  });

  it("ALL_BOOKING_STATUSES is a superset of every other set", () => {
    for (const set of [VISIBLE_ON_SCHEDULE, OCCUPIES_COURT, MUTABLE_BOOKING_STATUSES]) {
      for (const s of set) expect(ALL_BOOKING_STATUSES as readonly string[]).toContain(s);
    }
  });
});
