"use client";

import { useActionState, useState } from "react";
import { Banknote, QrCode, Wallet } from "lucide-react";
import { recordPayment, type ActionState } from "@/app/app/(protected)/actions";
import { formatIDR } from "@/lib/availability";
import type { BalanceState } from "@/app/app/(protected)/actions";

const initial: ActionState = { error: null };

/**
 * Staff-safe "Catat Bayar" for jadwal/agenda rows.
 *
 * Pegawai never opens /app/laporan/pembayaran and never reads the ledger. Opening
 * the form fetches only the single-booking aggregate (price/paid/
 * outstanding) via the staff-safe balance endpoint, then posts via the
 * same staff-safe recordPayment action the owner form uses. Overpayment is
 * rejected server-side with zero tolerance; the UI also clamps.
 */
export default function StaffPaymentButton({ bookingId }: { bookingId: string }) {
  const [open, setOpen] = useState(false);
  const [bal, setBal] = useState<BalanceState | null>(null);
  const [balError, setBalError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleOpen() {
    setOpen(true);
    if (bal || balError || loading) return;
    setLoading(true);
    const { getBookingBalance } = await import("@/app/app/(protected)/actions");
    const r = await getBookingBalance(bookingId);
    if (r.error || !r.data) setBalError(r.error ?? "Gagal memuat sisa tagihan.");
    else setBal(r.data);
    setLoading(false);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={handleOpen}
        className="manager-tap inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/60"
        title="Catat pembayaran untuk booking ini (tanpa membuka halaman pembayaran)"
      >
        <Wallet className="h-3.5 w-3.5" />
        Bayar
      </button>
    );
  }

  return (
    <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/20">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-[11px] font-black text-emerald-800 dark:text-emerald-200">
          Catat pembayaran
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="manager-tap rounded-lg px-2 py-1 text-[11px] font-bold text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
        >
          Tutup
        </button>
      </div>
      {loading ? (
        <p className="text-[11px] font-semibold text-zinc-500">Memuat sisa tagihan…</p>
      ) : balError || !bal ? (
        <p role="alert" className="text-[11px] font-semibold text-red-500">
          {balError ?? "Gagal memuat sisa tagihan."}
        </p>
      ) : bal.outstanding <= 0 ? (
        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
          Lunas — tidak ada sisa tagihan.
        </p>
      ) : (
        <>
          <p className="mb-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
            Sisa {formatIDR(bal.outstanding)} dari {formatIDR(bal.price)}
            {bal.paid > 0 ? ` (sudah masuk ${formatIDR(bal.paid)})` : ""}
          </p>
          <StaffPaymentFields
            bookingId={bookingId}
            outstanding={bal.outstanding}
            onPaid={() => setOpen(false)}
          />
        </>
      )}
    </div>
  );
}

function StaffPaymentFields({
  bookingId,
  outstanding,
  onPaid,
}: {
  bookingId: string;
  outstanding: number;
  onPaid: () => void;
}) {
  const [state, formAction, pending] = useActionState(recordPayment, initial);
  const [amount, setAmount] = useState(String(outstanding));
  const [method, setMethod] = useState<"cash" | "qris">("cash");

  if (state.ok) {
    // Render the success state without an effect: the action already
    // revalidates. The user closes manually so the success is seen.
    return (
      <div className="rounded-lg bg-emerald-50 px-3 py-2 dark:bg-emerald-500/10">
        <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
          Pembayaran tercatat
        </p>
        <button
          type="button"
          onClick={onPaid}
          className="manager-tap mt-1.5 min-h-[40px] w-full rounded-xl bg-emerald-600 py-2 text-xs font-black text-white transition hover:bg-emerald-500"
        >
          Selesai
        </button>
      </div>
    );
  }

  return (
    <form action={formAction}>
      <input type="hidden" name="booking_id" value={bookingId} />
      <input type="hidden" name="method" value={method} />
      <div className="flex gap-1.5">
        <input
          name="amount"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 9))}
          placeholder="Nominal"
          aria-label="Nominal pembayaran"
          required
          className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm font-bold text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
        />
        <button
          type="button"
          onClick={() => setAmount(String(Math.ceil(outstanding / 2)))}
          title="Setengah sisa tagihan (DP)"
          className="manager-tap rounded-xl border border-zinc-200 bg-white px-2.5 text-[11px] font-bold text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          ½ DP
        </button>
        <button
          type="button"
          onClick={() => setMethod(method === "cash" ? "qris" : "cash")}
          aria-pressed={method === "qris"}
          aria-label="Metode pembayaran"
          className={`manager-tap inline-flex items-center gap-1 rounded-xl border px-2.5 text-xs font-black transition ${
            method === "cash"
              ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900"
              : "border-emerald-500 bg-emerald-500 text-white"
          }`}
        >
          {method === "cash" ? (
            <>
              <Banknote className="h-3.5 w-3.5" />
              Cash
            </>
          ) : (
            <>
              <QrCode className="h-3.5 w-3.5" />
              QRIS
            </>
          )}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="mt-1.5 text-[11px] font-semibold text-red-500">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="manager-tap mt-1.5 min-h-[44px] w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-black text-white transition hover:bg-emerald-500 disabled:opacity-50"
      >
        {pending ? "Menyimpan…" : `Catat ${formatIDR(Number(amount || 0))}`}
      </button>
    </form>
  );
}
