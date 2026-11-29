"use client";

import { useActionState, useEffect, useState } from "react";
import { Pause, Play, Plus } from "lucide-react";
import ConfirmActionButton from "./ConfirmAction";
import {
  extendSeries,
  setSeriesStatus,
  type SeriesState,
} from "@/app/app/(protected)/actions";

const initial: SeriesState = { error: null };

export default function SeriesControls({
  seriesId,
  status,
}: {
  seriesId: string;
  status: string;
}) {
  const [info, setInfo] = useState<string | null>(null);
  useEffect(() => {
    if (!info) return;
    const timer = setTimeout(() => setInfo(null), 5000);
    return () => clearTimeout(timer);
  }, [info]);

  const [statusState, statusAction, statusPending] = useActionState(
    async (prev: SeriesState, formData: FormData) => {
      const next = await setSeriesStatus(prev, formData);
      setInfo(next.error ? null : next.info ?? null);
      return next;
    },
    initial
  );
  const [extState, extAction, extPending] = useActionState(
    async (prev: SeriesState, formData: FormData) => {
      const next = await extendSeries(prev, formData);
      setInfo(next.error ? null : next.info ?? null);
      return next;
    },
    initial
  );

  const btn =
    "manager-tap inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 disabled:opacity-50";

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {status === "active" ? (
        <ConfirmActionButton
          formAction={statusAction}
          fields={{ series_id: seriesId, status: "paused" }}
          pending={statusPending}
          error={statusState.error}
          title="Jeda langganan?"
          description="Slot yang masih dipegang series ini akan dilepas, sehingga jadwal bisa dibooking orang lain. Kamu bisa mengaktifkannya lagi kapan saja."
          confirmLabel="Ya, jeda"
          triggerLabel="Jeda langganan"
          triggerClassName={`${btn} border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800`}
          confirmClassName="manager-tap inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-zinc-900 px-4 text-xs font-bold text-white transition hover:bg-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
        >
          <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          Jeda
        </ConfirmActionButton>
      ) : (
        <form action={statusAction}>
          <input type="hidden" name="series_id" value={seriesId} />
          <input type="hidden" name="status" value="active" />
          <button type="submit" disabled={statusPending} className={`${btn} border-emerald-300 text-emerald-600 hover:bg-emerald-50 dark:border-emerald-900/60 dark:text-emerald-300 dark:hover:bg-emerald-950/40`}>
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Aktifkan
          </button>
        </form>
      )}
      {status !== "ended" && (
        <>
          <form action={extAction}>
            <input type="hidden" name="series_id" value={seriesId} />
            <button
              type="submit"
              disabled={extPending || status !== "active"}
              title={status === "active" ? "Tambah 8 minggu ke depan" : "Aktifkan dulu"}
              className={`${btn} border-zinc-300 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800`}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              +8 mgg
            </button>
          </form>
          <ConfirmActionButton
            formAction={statusAction}
            fields={{ series_id: seriesId, status: "ended" }}
            pending={statusPending}
            error={statusState.error}
            title="Akhiri langganan?"
            description="Series ini berhenti permanen dan slot yang masih dipegang langsung dilepas. Riwayat pembayaran tetap tersimpan."
            confirmLabel="Ya, akhiri"
            triggerLabel="Akhiri langganan"
            triggerClassName={`${btn} border-red-200 text-red-500 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40`}
          >
            Akhiri
          </ConfirmActionButton>
        </>
      )}
      {/* Pausing or ending releases the courts the series was holding.
          The result was thrown away, so the buttons gave no feedback at
          all and the schedule silently emptied. */}
      {info && (
        <span role="status" className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">{info}</span>
      )}
      {statusState.error && (
        <span role="alert" className="text-[10px] font-semibold text-red-500 dark:text-red-400">{statusState.error}</span>
      )}
      {extState.error && (
        <span role="alert" className="text-[10px] font-semibold text-red-500 dark:text-red-400">{extState.error}</span>
      )}
    </div>
  );
}
