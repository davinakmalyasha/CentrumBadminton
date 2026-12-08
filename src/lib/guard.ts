import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/proxy/client";

/**
 * Page guards + role, all resolved from the ONE cached /v1/auth/me call
 * per request (proxy client's cachedGetUser). /me returns the live
 * profile (role/full_name read fresh from sports_users per call, and
 * inactive users resolve to no-rows → 401), so these helpers need no
 * separate is_owner/is_staff RPCs — layout, guards and getRole across a
 * whole navigation share a single backend round trip. cache() here keeps
 * the resolved client/guard result stable within the render pass.
 */
export const requireOwnerPage = cache(async function requireOwnerPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.role !== "owner") redirect("/app");
  return supabase;
});

export const requireStaffPage = cache(async function requireStaffPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // /me only resolves for a live staff session (session resolve + active
  // profile), so a resolved user IS the staff check.
  if (!user) {
    redirect("/app/login");
  }
  return supabase;
});

export const getRole = cache(
  async function getRole(): Promise<"owner" | "pegawai"> {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      return user?.role === "owner" ? "owner" : "pegawai";
    } catch {
      // Degrade to the staff view on backend outage, matching the old
      // is_owner RPC behavior (error → data null → pegawai).
      return "pegawai";
    }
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
