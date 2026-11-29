"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import { voidSale, type KantinActionState } from "@/app/app/(protected)/kantin/actions";
import ConfirmActionButton from "../ConfirmAction";

const initial: KantinActionState = { error: null };

export default function VoidSaleButton({ saleId }: { saleId: string }) {
  const [state, formAction, pending] = useActionState(voidSale, initial);

  return (
    <ConfirmActionButton
      formAction={formAction}
      fields={{ sale_id: saleId }}
      pending={pending}
      error={state.error}
      title="Batalkan penjualan?"
      description="Stok yang terjual dikembalikan dan transaksi ditandai dibatalkan. Riwayatnya tetap tersimpan."
      confirmLabel="Ya, batalkan"
      triggerLabel="Batalkan penjualan (stok dikembalikan)"
      triggerClassName="manager-tap flex h-11 w-11 items-center justify-center rounded-lg border border-red-200 bg-white text-red-500 transition hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none disabled:opacity-50 dark:border-red-900/60 dark:bg-zinc-900 dark:text-red-300 dark:hover:bg-red-950/40"
    >
      <Trash2 className="h-4 w-4" aria-hidden="true" />
    </ConfirmActionButton>
  );
}
