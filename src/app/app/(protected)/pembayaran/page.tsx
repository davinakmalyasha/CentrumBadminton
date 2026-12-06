import { redirect } from "next/navigation";

/**
 * Pembayaran merged into Laporan (it is a money surface, and Laporan is
 * the money hub). This shim keeps old bookmarks/deep links working —
 * including ?date= from Riwayat Booking — by redirecting to the new
 * home of the same page. Delete once no traffic hits the old URL.
 */
export default async function PembayaranRedirect({
  searchParams,
}: {
  searchParams: Promise<{ date?: string }>;
}) {
  const sp = await searchParams;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date : null;
  redirect(date ? `/app/laporan/pembayaran?date=${date}` : "/app/laporan/pembayaran");
}
