"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import { deletePayment, type ActionState } from "@/app/app/(protected)/actions";
import ConfirmActionButton from "./ConfirmAction";
import { useRole } from "./RoleContext";

const initial: ActionState = { error: null };

export default function DeletePaymentButton({ paymentId }: { paymentId: string }) {
  const { role } = useRole();
  const [state, formAction, pending] = useActionState(deletePayment, initial);

  if (role !== "owner") return null;

  return (
    <ConfirmActionButton
      formAction={formAction}
      fields={{ payment_id: paymentId }}
      pending={pending}
      error={state.error}
      title="Hapus pembayaran?"
      description="Catatan pembayaran ini dihapus dari laporan dan tidak bisa dikembalikan. Booking tetap tersimpan."
      confirmLabel="Ya, hapus"
      triggerLabel="Hapus pembayaran (owner)"
      triggerClassName="manager-tap flex h-11 w-11 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-red-50 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none dark:text-zinc-500 dark:hover:bg-red-950/40 dark:hover:text-red-300"
    >
      <Trash2 className="h-4 w-4" aria-hidden="true" />
    </ConfirmActionButton>
  );
}
