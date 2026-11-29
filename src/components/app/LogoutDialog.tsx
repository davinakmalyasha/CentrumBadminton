"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useFormStatus } from "react-dom";
import { LogOut, X } from "lucide-react";
import { signOut } from "@/app/app/(protected)/actions";

function ConfirmButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="manager-tap inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      {pending ? "Keluar…" : "Ya, keluar"}
    </button>
  );
}

/**
 * Modal konfirmasi keluar. Aksi signOut asli tetap dipakai tanpa perubahan.
 *
 * Native <dialog> supplies the Tab trap, Escape handling and focus restore
 * that the old div-based modal lacked. A requestAnimationFrame fallback
 * covers the drawer case, where the trigger itself is unmounted first.
 */
export default function LogoutDialog({
  open,
  displayName,
  roleLabel,
  returnFocusRef,
  fallbackFocusRef,
  onClose,
}: {
  open: boolean;
  displayName: string;
  roleLabel: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const restoreRaf = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const el = dialogRef.current;
    if (!el) return;
    if (!el.open) el.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      if (restoreRaf.current !== null) cancelAnimationFrame(restoreRaf.current);
    };
  }, [open]);

  if (!open) return null;

  function closeAndRestore() {
    onClose();
    restoreRaf.current = requestAnimationFrame(() => {
      const trigger = returnFocusRef?.current;
      const fallback = fallbackFocusRef?.current;
      if (trigger?.isConnected) trigger.focus();
      else if (fallback?.isConnected) fallback.focus();
    });
  }

  return (
    <dialog
      ref={dialogRef}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="logout-title"
      aria-describedby="logout-desc"
      onClose={closeAndRestore}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialogRef.current?.close();
      }}
      className="manager-modal m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-zinc-950/50 backdrop:backdrop-blur-[2px] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-50"
    >
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="logout-title" className="text-base font-extrabold tracking-tight">
              Keluar dari akun?
            </h2>
            <p
              id="logout-desc"
              className="mt-1 text-sm leading-relaxed text-zinc-500 dark:text-zinc-400"
            >
              {displayName} · {roleLabel}. Kamu harus masuk lagi untuk mengelola
              booking &amp; pembayaran.
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Tutup dialog keluar"
            className="manager-tap flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <form action={signOut} className="mt-4 flex gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            className="manager-tap inline-flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-zinc-200 px-4 py-2.5 text-sm font-bold text-zinc-700 transition hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Batal
          </button>
          <ConfirmButton />
        </form>
      </div>
    </dialog>
  );
}
