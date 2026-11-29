"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import { deleteExpense, type ActionState } from "@/app/app/(protected)/actions";
import ConfirmActionButton from "./ConfirmAction";

const initial: ActionState = { error: null };

export default function DeleteExpenseButton({ expenseId }: { expenseId: string }) {
  const [state, formAction, pending] = useActionState(deleteExpense, initial);

  return (
    <ConfirmActionButton
      formAction={formAction}
      fields={{ expense_id: expenseId }}
      pending={pending}
      error={state.error}
      title="Hapus pengeluaran?"
      description="Catatan pengeluaran ini dihapus permanen dan tidak lagi mengurangi laba."
      confirmLabel="Ya, hapus"
      triggerLabel="Hapus pengeluaran"
      triggerClassName="manager-tap flex h-11 w-11 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-red-50 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none dark:text-zinc-500 dark:hover:bg-red-950/40 dark:hover:text-red-300"
    >
      <Trash2 className="h-4 w-4" aria-hidden="true" />
    </ConfirmActionButton>
  );
}
