"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";

/**
 * Small destructive-action confirmation built on the native <dialog>.
 *
 * Native modal dialogs already trap Tab, close on Escape and restore focus
 * to the trigger, so this is preferred over another hand-rolled overlay.
 * The caller keeps its useActionState and passes the resulting formAction,
 * pending flag and error; the dialog lives inside the row it protects, so a
 * successful delete/revalidate unmounts it.
 */
export default function ConfirmActionButton({
  formAction,
  fields,
  pending,
  error,
  title,
  description,
  confirmLabel = "Ya, lanjutkan",
  pendingLabel = "Memproses…",
  triggerLabel,
  triggerTitle,
  triggerClassName,
  confirmClassName,
  children,
}: {
  formAction: (formData: FormData) => void;
  fields: Record<string, string>;
  pending: boolean;
  error?: string | null;
  title: string;
  description: string;
  confirmLabel?: string;
  pendingLabel?: string;
  triggerLabel: string;
  triggerTitle?: string;
  triggerClassName: string;
  confirmClassName?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasPending = useRef(false);
  const titleId = useId();
  const descriptionId = useId();

  function openDialog() {
    dialogRef.current?.showModal();
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  // Close on a completed submit that reported no error, even when the row
  // itself survives (for example a status change that re-renders in place).
  useEffect(() => {
    if (wasPending.current && !pending && !error) closeDialog();
    wasPending.current = pending;
  }, [pending, error]);

  return (
    <>
      <button
        type="button"
        onClick={openDialog}
        aria-label={triggerLabel}
        aria-haspopup="dialog"
        title={triggerTitle ?? triggerLabel}
        className={triggerClassName}
      >
        {children}
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}
        className="manager-modal m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-zinc-950/60 backdrop:backdrop-blur-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
      >
        <form action={formAction} className="p-5">
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <h2 id={titleId} className="text-base font-extrabold tracking-tight">
            {title}
          </h2>
          <p
            id={descriptionId}
            className="mt-1 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400"
          >
            {description}
          </p>
          {error && (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </p>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              autoFocus
              onClick={closeDialog}
              className="manager-tap inline-flex min-h-[44px] items-center rounded-xl border border-zinc-200 px-4 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={pending}
              className={
                confirmClassName ??
                "manager-tap inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white transition hover:bg-red-700 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              }
            >
              {pending && (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              {pending ? pendingLabel : confirmLabel}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
