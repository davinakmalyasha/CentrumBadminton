// Authenticated manager subtree is fully dynamic by design (per-user
// session + live data on every page): under Cache Components this opts
// the segment out of shell prerendering (blocking route) while the
// public landing keeps its PPR static shell.
export const instant = false;

import { redirect } from "next/navigation";
import { createClient, type AuthUser } from "@/lib/proxy/client";
import AppShell from "@/components/app/AppShell";
import { RoleProvider } from "@/components/app/RoleContext";


/**
 * Real session validation + role loading.
 * Combined with the optimistic check in src/proxy.ts this guards /app/*.
 * Sessions last 7 days — there is no idle timeout; logout is manual only.
 */
export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  let user: AuthUser | null = null;
  try {
    const res = await supabase.auth.getUser();
    user = res.data.user;
  } catch (e) {
    const status = (e as { status?: number })?.status;
    if (status === 429) {
      // Rate limited — show inline retry instead of logging out.
      throw new Error("Terlalu banyak permintaan, coba lagi 1 menit (rate limit).");
    }
    // A timeout / 5xx / unreachable backend is not a logout. Surface it
    // instead of bouncing the user to the login screen during an outage.
    throw new Error(
      "Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi."
    );
  }

  if (!user) {
    redirect("/app/login");
  }

  // Role/name come straight from /v1/auth/me (the cached getUser above):
  // the backend resolves the live profile per call and inactive users
  // already fail resolution there (401 → no user → login above), so a
  // second profiles round trip here bought nothing. is_active is still
  // honored defensively if the payload ever carries it.
  if (user.is_active === false) {
    redirect("/app/login");
  }
  const role = user.role === "owner" ? "owner" : "pegawai";

  return (
    <RoleProvider role={role}>
      <AppShell
        displayName={user.full_name || user.email || "Pengguna"}
        roleLabel={role === "owner" ? "Owner" : "Pegawai"}
      >
        {children}
      </AppShell>
    </RoleProvider>
  );
}
