import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/proxy/client";
import { getRole } from "@/lib/guard";
import { DataUnavailable, EmptyState, firstError } from "@/components/app/EmptyState";
import KantinPos, { type PosBooking, type PosProduct } from "@/components/app/kantin/KantinPos";
import KantinSubnav from "@/components/app/kantin/KantinSubnav";
import { ValueBar } from "@/components/app/PageSkeleton";

export const metadata = { title: "Kantin · Centrum Manager" };

/**
 * Static frame first: heading + subnav paint instantly (role is one fast
 * RPC); the catalogue + today's bookings arrive in the Suspense island,
 * whose fallback is the POS tile grid with skeleton tiles.
 */
export default function KantinPage() {

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-black tracking-tight text-zinc-900 dark:text-zinc-50">
          Kantin
        </h1>
        <p className="mt-0.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
          Ketuk produk untuk masuk keranjang — total dihitung otomatis dari
          harga tersimpan.
        </p>
      </div>

      <KantinSubnav active="/app/kantin" />

      <Suspense fallback={<PosFallback />}>
        <KantinData />
      </Suspense>
    </div>
  );
}

/** POS tile grid frame — product names/prices are the data. */
function PosFallback() {
  return (
    <div aria-busy="true" className="space-y-3">
      <span role="status" className="sr-only">
        Memuat…
      </span>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="space-y-2 rounded-xl border border-dashed border-zinc-300 p-3 dark:border-zinc-700"
          >
            <ValueBar className="h-4 w-3/4 max-w-full" />
            <ValueBar className="h-3 w-1/2" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <ValueBar className="h-4 w-40 max-w-full" />
      </div>
    </div>
  );
}

async function KantinData() {
  // Legalizes the clock read below (today) under Cache Components.
  await connection();
  const supabase = await createClient();

  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
  }).format(new Date());

  // Role runs concurrently with the reads (previously serialized in
  // front of them); it is only needed for the empty-catalogue copy.
  const [isOwner, productsRes, bookingsRes] = await Promise.all([
    getRole().then((r) => r === "owner"),
    supabase
      .from("kantin_products")
      .select("id,name,category,price,track_stock,stock,low_stock_threshold")
      .eq("is_active", true)
      .order("category")
      .order("name"),
    supabase
      .from("bookings")
      .select("id,customer_name,start_time,courts(name)")
      .eq("booking_date", today)
      .neq("status", "cancelled")
      .order("start_time"),
  ]);

  const products = (productsRes.data ?? []) as PosProduct[];
  const bookings = (bookingsRes.data ?? []) as unknown as Array<{
    id: string;
    customer_name: string;
    start_time: string;
    courts: { name: string } | null;
  }>;
  const readError = firstError(productsRes, bookingsRes);
  const capped = [
    productsRes.truncated ? "produk" : null,
    bookingsRes.truncated ? "booking hari ini" : null,
  ].filter((x): x is string => x !== null);

  const bookingOptions: PosBooking[] = bookings.map((b) => ({
    id: b.id,
    label: `${b.customer_name} · ${b.start_time.slice(0, 5)} · ${b.courts?.name ?? ""}`,
  }));

  if (readError) {
    return <DataUnavailable detail={readError} />;
  }

  return (
    <>
      {capped.length > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
          Data dibatasi oleh server ({capped.join(" & ")}). Sebagian item tidak
          tampil — jangan tutup kas sebelum memastikan totalnya lengkap.
        </p>
      )}

      {products.length === 0 ? (
        <div className="space-y-2">
          <EmptyState
            title="Katalog masih kosong"
            body={
              isOwner
                ? "Tambah produk beserta harga dan modalnya dulu, lalu kasir bisa dipakai. Stok dan riwayat penjualan ada di tab di atas."
                : "Belum ada produk yang bisa dijual. Minta owner menambahkan produk terlebih dahulu."
            }
            action={
              isOwner
                ? { href: "/app/kantin/produk", label: "Tambah produk" }
                : undefined
            }
          />
          {!isOwner && (
            <p className="text-center text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Khusus owner: tambah produk lewat tab Produk.
            </p>
          )}
        </div>
      ) : (
        <KantinPos products={products} bookings={bookingOptions} />
      )}
    </>
  );
}
