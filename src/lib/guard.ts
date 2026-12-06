import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/proxy/client";

/**
 * Page-level guard for owner-only routes (laporan, pengeluaran, series,
 * blokir, pengaturan). Pegawai / guests are redirected to the dashboard.
 */
// cache() memoizes per request render pass: layout + page frame + every
// island share ONE guard RPC instead of one per await site. This is what
// lets islands own the guard (frame paints first) without multiplying
// backend round trips.
export const requireOwnerPage = cache(async function requireOwnerPage() {
  const supabase = await createClient();
  // Single RPC, deliberately: this guard runs before the static frame can
  // stream on every navigation to an owner page, so a preceding getUser()
  // round trip doubled the perceived lag. is_owner is false for pegawai
  // AND for guests/invalid sessions (the proxy forwards the session
  // cookie; no cookie never reaches here — src/proxy.ts redirects first,
  // and an invalid cookie lands on /app where the layout sends it to
  // login). getRole() below already relies on the same one-RPC shape.
  const { data } = await supabase.rpc("is_owner");
  if (data !== true) redirect("/app");
  return supabase;
});

export const requireStaffPage = cache(async function requireStaffPage() {
  const supabase = await createClient();
  // is_staff returns true for any authenticated staff (owner or pegawai)
  // via proxy, and false without a valid staff session — one RPC covers
  // both the signed-in and the staff checks (see requireOwnerPage).
  const { data } = await supabase.rpc("is_staff");
  if (data !== true) {
    redirect("/app/login");
  }
  return supabase;
});

export const getRole = cache(
  async function getRole(): Promise<"owner" | "pegawai"> {
    const supabase = await createClient();
    const { data } = await supabase.rpc("is_owner");
    return data === true ? "owner" : "pegawai";
  }
);

/**
 * Ledger maths shared by the owner payment screen and its tests.
 *
 * `paid` must be summed over a window that includes payments made BEFORE
 * the selected booking date. Summing only the selected day's payments made
 * a DP paid yesterday invisible today: the page offered the full price as
 * outstanding and let the owner overpay. Payments are deliberately not
 * filtered by booking date here — the booking id is the only key.
 */
export function paymentTotalsByBooking(
  payments: Array<{ booking_id: string; amount: number | string }>
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const p of payments) {
    totals.set(
      p.booking_id,
      (totals.get(p.booking_id) ?? 0) + Number(p.amount)
    );
  }
  return totals;
}

/** Never offer a negative balance as outstanding. */
export function outstandingAmount(price: number, paid: number): number {
  return Math.max(Number(price) - Number(paid), 0);
}
