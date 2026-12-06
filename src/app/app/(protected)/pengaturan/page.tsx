import { Suspense } from "react";
import { connection } from "next/server";
import { requireOwnerPage } from "@/lib/guard";
import { DataUnavailable, EmptyState, firstError } from "@/components/app/EmptyState";
import { addMonths, currentMonthKey } from "@/lib/months";
import { pricingRuleFor, todayISO } from "@/lib/availability";
import { Users, Wallet } from "lucide-react";
import Shuttlecock from "@/components/icons/Shuttlecock";
import {
  NewCourtForm,
  NewStaffForm,
  PricingRuleForm,
  RenameCourtForm,
} from "@/components/app/SettingsForms";
import { ToggleCourtActiveButton, ToggleStaffActiveButton } from "@/components/app/SettingsControls";
import { VenueHoursFields } from "@/components/app/SettingsForms";
import MfaSettings from "@/components/app/MfaSettings";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "Pengaturan · Centrum Manager" };

type CourtRow = { id: string; name: string; is_active: boolean; sort_order: number };
type PriceRow = {
  id: string;
  valid_from: string;
  open_time: string;
  close_time: string;
  day_end: string;
  price_day: number;
  price_evening: number;
};
type ProfileRow = {
  id: string;
  full_name: string;
  phone: string | null;
  role: string;
  is_active: boolean;
};



const sectionCls =
  "rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900";
const sectionTitleCls =
  "mb-3 flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50";

/**
 * Static frame first: the three settings cards (headings + the forms that
 * need no reads) paint instantly. Each section's data is its own Suspense
 * island, so one failed read now shows its error in its own card instead
 * of replacing the whole settings page (previously any single failure
 * hid Courts, Pricing, and Staff all at once).
 */
export default async function PengaturanPage() {
  // The frame computes next month for the pricing form — a clock read
  // that is only legal in dynamic rendering. connection() resolves
  // immediately (no network), so the frame still streams first; the
  // guard/data islands remain Suspense holes below it.
  await connection();
  return (
    <div className="space-y-5">
      {/* Courts. This list used to render an empty <ul> with no message
          at all, so a tenant with no courts looked identical to one whose
          courts failed to load — and every other page then rendered
          empty too, which reads as "the app is broken". */}
      <section className={sectionCls}>
        <h2 className={sectionTitleCls}>
          <Shuttlecock className="h-4 w-4" /> Lapangan
        </h2>
        <Suspense fallback={<CourtRowsFallback />}>
          <CourtList />
        </Suspense>
        <NewCourtForm />
      </section>

      {/* Pricing */}
      <section className={sectionCls}>
        <h2 className={sectionTitleCls}>
          <Wallet className="h-4 w-4" /> Aturan Harga
        </h2>
        <Suspense fallback={<PricingFallback />}>
          <PricingSection />
        </Suspense>
        <PricingRuleForm nextMonth={addMonths(currentMonthKey(), 1)} />
      </section>

      {/* Staff */}
      <section className={sectionCls}>
        <h2 className="mb-1 flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
          <Users className="h-4 w-4" /> Staf
        </h2>
        <p className="mb-3 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
          Buat akun pegawai langsung dari sini, lalu bagikan email &amp; password.
          Nonaktifkan akses kapan pun tanpa menghapus data.
        </p>
        <Suspense fallback={<StaffFallback />}>
          <StaffSection />
        </Suspense>
      </section>

      <Suspense fallback={<MfaFallback />}>
        <MfaSection />
      </Suspense>
    </div>
  );
}

function CourtRowsFallback() {
  return (
    <ul className="mb-3 space-y-1.5" aria-busy="true">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      {[0, 1].map((i) => (
        <li
          key={i}
          className="flex items-center gap-2 rounded-xl bg-zinc-100 px-2.5 py-2 dark:bg-zinc-800"
        >
          <ValueBar className="h-9 flex-1" />
          <ValueBar className="h-9 w-24 shrink-0" />
        </li>
      ))}
    </ul>
  );
}

async function CourtList() {
  const supabase = await requireOwnerPage();
  const courtsRes = await supabase
    .from("courts")
    .select("id,name,is_active,sort_order")
    .order("sort_order");
  const readError = firstError(courtsRes);
  if (readError) {
    return <DataUnavailable detail={readError} />;
  }
  const courts = (courtsRes.data ?? []) as CourtRow[];

  if (courts.length === 0) {
    return (
      <EmptyState
        title="Belum ada lapangan"
        body="Mulai dari sini — tambah lapangan dulu, baru bisa membuat booking, melihat jadwal dan menghitung pendapatan."
      />
    );
  }

  return (
    <ul className="mb-3 space-y-1.5">
      {courts.map((c) => (
        <li
          key={c.id}
          className="group flex items-center gap-2 rounded-xl bg-zinc-100 px-2.5 py-2 dark:bg-zinc-800"
        >
          <RenameCourtForm courtId={c.id} name={c.name} sortOrder={c.sort_order} />
          <ToggleCourtActiveButton courtId={c.id} active={c.is_active} />
        </li>
      ))}
    </ul>
  );
}

function PricingFallback() {
  return (
    <div aria-busy="true">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="mb-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 p-3">
        <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Berlaku sekarang
        </p>
        <p className="mt-1">
          <ValueBar className="h-4 w-64 max-w-full" />
        </p>
      </div>
      <ValueBar className="h-11 w-full" />
    </div>
  );
}

async function PricingSection() {
  const supabase = await requireOwnerPage();
  const pricingRes = await supabase
    .from("pricing_rules")
    .select("id,valid_from,open_time,close_time,day_end,price_day,price_evening")
    .eq("is_active", true)
    .order("valid_from", { ascending: false });
  const readError = firstError(pricingRes);
  if (readError) {
    return <DataUnavailable detail={readError} />;
  }
  const rules = (pricingRes.data ?? []) as PriceRow[];
  const today = todayISO();
  // valid_from is sorted newest-first, so rules[0] can be a FUTURE rule.
  // Only the latest rule that is already in force is "Berlaku sekarang".
  const activeRule = pricingRuleFor(rules, today);
  const futureRules = rules.filter((r) => String(r.valid_from) > today);
  const pastRules = rules.filter(
    (r) => r.id !== activeRule?.id && String(r.valid_from) <= today
  );

  return (
    <>
      <div className="mb-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 p-3">
        <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Berlaku sekarang (sejak {activeRule?.valid_from ?? "—"})
        </p>
        <p className="mt-1 text-sm font-black text-zinc-900 dark:text-zinc-50">
          Siang Rp{Number(activeRule?.price_day ?? 0).toLocaleString("id-ID")} · Malam Rp
          {Number(activeRule?.price_evening ?? 0).toLocaleString("id-ID")}{" "}
          <span className="font-semibold text-zinc-500 dark:text-zinc-400">
            ({String(activeRule?.open_time ?? "").slice(0, 5)}–
            {String(activeRule?.close_time ?? "").slice(0, 5)})
          </span>
        </p>
      </div>
      {/* One control for opening hours. They used to be two independent
          settings with two different defaults (facilities 06:00-22:00,
          pricing rules 07:00-23:00), and the booking form offered slots
          from the rule while the backend enforced the facility — so a
          22:30 slot priced fine and was then refused. Editing one just
          moved the disagreement into the other. */}
      <VenueHoursFields
        openTime={String(activeRule?.open_time ?? "07:00").slice(0, 5)}
        closeTime={String(activeRule?.close_time ?? "23:00").slice(0, 5)}
      />
      {futureRules.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
            Akan berlaku
          </p>
          {futureRules.map((r) => (
            <p key={r.id} className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              sejak {r.valid_from}: siang {formatK(Number(r.price_day))} / malam{" "}
              {formatK(Number(r.price_evening))}
            </p>
          ))}
        </div>
      )}
      {pastRules.length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
            Riwayat aturan
          </p>
          {pastRules.map((r) => (
            <p key={r.id} className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              sejak {r.valid_from}: siang {formatK(Number(r.price_day))} / malam{" "}
              {formatK(Number(r.price_evening))}
            </p>
          ))}
        </div>
      )}
    </>
  );
}

function StaffFallback() {
  return (
    <div aria-busy="true">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <ValueBar className="h-11 w-full" />
      <ul className="mt-3 space-y-2">
        {[0, 1].map((i) => (
          <li
            key={i}
            className="flex items-center justify-between gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 py-2.5"
          >
            <div className="min-w-0">
              <ValueBar className="h-4 w-36 max-w-full" />
              <p className="mt-1">
                <ValueBar className="h-3 w-24" />
              </p>
            </div>
            <ValueBar className="h-8 w-24 shrink-0" />
          </li>
        ))}
      </ul>
    </div>
  );
}

async function StaffSection() {
  const supabase = await requireOwnerPage();
  const [profilesRes, mfaRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id,full_name,phone,role,is_active")
      .order("created_at"),
    supabase.auth.getMfaStatus().then(
      (status) => ({ status, error: null }),
      (_error: unknown) => ({
        status: null,
        error: "Status MFA tidak dapat dimuat. Coba muat ulang halaman.",
      })
    ),
  ]);
  const readError = firstError(profilesRes);
  if (readError) {
    return <DataUnavailable detail={readError} />;
  }
  const profiles = (profilesRes.data ?? []) as ProfileRow[];

  return (
    <>
      <NewStaffForm mfaEnabled={mfaRes.status?.enabled ?? false} />
      <ul className="mt-3 space-y-2">
        {profiles.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 px-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-50">
                {p.full_name || "(tanpa nama)"}{" "}
                <span
                  className={`ml-1 rounded-full px-2 py-0.5 align-middle text-[9px] font-bold uppercase ${
                    p.role === "owner"
                      ? "bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                  }`}
                >
                  {p.role}
                </span>
              </p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">{p.phone ?? "—"}</p>
            </div>
            <ToggleStaffActiveButton profileId={p.id} active={p.is_active} />
          </li>
        ))}
      </ul>
    </>
  );
}

function MfaFallback() {
  return (
    <section className={sectionCls} aria-busy="true">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <h2 className="mb-1 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
        Autentikasi Dua Langkah (MFA)
      </h2>
      <p className="mb-3">
        <ValueBar className="h-3 w-72 max-w-full" />
      </p>
      <ValueBar className="h-10 w-40" />
    </section>
  );
}

// listMyDevices() scopes to the caller via RLS + explicit profile filter;
// the previous raw push_subscriptions query worked only because RLS
// happened to scope it — brittle and easy to regress.
async function MfaSection() {
  const supabase = await requireOwnerPage();
  const mfaRes = await supabase.auth.getMfaStatus().then(
    (status) => ({ status, error: null }),
    (_error: unknown) => ({
      status: null,
      error: "Status MFA tidak dapat dimuat. Coba muat ulang halaman.",
    })
  );
  return (
    <MfaSettings initialStatus={mfaRes.status} initialError={mfaRes.error} />
  );
}

function formatK(n: number): string {
  return `Rp${n.toLocaleString("id-ID")}`;
}
