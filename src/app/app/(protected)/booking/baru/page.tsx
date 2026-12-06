import { Suspense } from "react";
import { createClient } from "@/lib/proxy/client";
import { getRole } from "@/lib/guard";
import { DataUnavailable, EmptyState, firstError } from "@/components/app/EmptyState";
import { todayISO, type PricingInfo, type PricingRule } from "@/lib/availability";
import BookingForm from "@/components/app/BookingForm";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "Booking Baru · Centrum Manager" };

const FALLBACK_PRICING: PricingInfo = {
  openHour: 7,
  closeHour: 23,
  dayEndHour: 17,
  priceDay: 40000,
  priceEvening: 50000,
};

/**
 * Static frame first: heading paints instantly; courts/pricing/customers
 * (the form's options) arrive in the island. The fallback is the form card
 * with label-shaped bars — the form's real labels render with the data.
 */
export default async function NewBookingPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; court?: string; hour?: string }>;
}) {
  const sp = await searchParams;
  const today = todayISO();
  const date =
    /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const hour = /^\d{1,2}$/.test(sp.hour ?? "") ? Number(sp.hour) : null;
  const court = /^[0-9a-f-]{36}$/i.test(sp.court ?? "") ? sp.court! : null;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Booking Baru
        </h1>
        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Catat booking walk-in atau WhatsApp.
        </p>
      </div>

      <Suspense fallback={<BookingFormFallback />}>
        <BookingFormData date={date} court={court} hour={hour} />
      </Suspense>
    </div>
  );
}

/** Form card frame — options/prices are the data. */
function BookingFormFallback() {
  return (
    <div
      aria-busy="true"
      className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <span role="status" className="sr-only">
        Memuat…
      </span>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="space-y-1.5">
          <ValueBar className="h-3 w-24" />
          <ValueBar className="h-11 w-full rounded-xl" />
        </div>
      ))}
      <ValueBar className="h-11 w-full rounded-xl" />
    </div>
  );
}

async function BookingFormData({
  date,
  court,
  hour,
}: {
  date: string;
  court: string | null;
  hour: number | null;
}) {
  const supabase = await createClient();
  const [courtsRes, pricingRes, customersRes] = await Promise.all([
    supabase.from("courts").select("id,name").eq("is_active", true).order("sort_order"),
    supabase.rpc<PricingRule[]>("get_pricing_for", { p_date: date }),
    supabase
      .from("customers")
      .select("name,phone")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const p = pricingRes.data?.[0];
  const pricing: PricingInfo = p
    ? {
        openHour: Number(p.open_time.slice(0, 2)),
        closeHour: Number(p.close_time.slice(0, 2)),
        dayEndHour: Number(p.day_end.slice(0, 2)),
        priceDay: Number(p.price_day),
        priceEvening: Number(p.price_evening),
      }
    : FALLBACK_PRICING;

  const courts = (courtsRes.data ?? []) as Array<{ id: string; name: string }>;
  const readError = firstError(courtsRes, pricingRes, customersRes);
  const courtsCapped = courtsRes.truncated === true;

  if (readError) {
    return <DataUnavailable detail={readError} />;
  }

  if (courts.length === 0) {
    const isOwner = (await getRole()) === "owner";
    return (
      <div className="space-y-2">
        <EmptyState
          title="Belum ada lapangan"
          body={
            isOwner
              ? "Booking baru butuh minimal satu lapangan. Tambahkan lapangan dulu di Pengaturan."
              : "Booking baru butuh minimal satu lapangan. Minta owner menambahkan lapangan terlebih dahulu."
          }
          action={
            isOwner
              ? { href: "/app/pengaturan", label: "Buka Pengaturan" }
              : undefined
          }
        />
        {!isOwner && (
          <p className="text-center text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Khusus owner: tambah lapangan di menu Pengaturan.
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      {courtsCapped && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          Daftar lapangan dibatasi oleh server. Sebagian lapangan mungkin
          tidak muncul di pilihan.
        </p>
      )}
      <BookingForm
        courts={courts}
        pricing={pricing}
        customers={(customersRes.data ?? []) as Array<{ name: string; phone: string }>}
        defaultDate={date}
        defaultCourtId={court}
        defaultStartHour={hour}
      />
    </>
  );
}
