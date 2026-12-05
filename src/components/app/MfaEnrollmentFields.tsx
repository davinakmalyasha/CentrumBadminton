"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, TriangleAlert } from "lucide-react";
import type { MfaEnrollment } from "@/lib/proxy/client";

function CopyButton({ value, label }: { value: string; label: string }) {
  const [feedback, setFeedback] = useState("");
  const lastMessage = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  function report(ok: boolean) {
    let message = ok ? "Tersalin" : "Gagal menyalin";
    if (message === lastMessage.current) message += "\u00A0";
    lastMessage.current = message;
    if (timer.current) clearTimeout(timer.current);
    setFeedback(message);
    timer.current = setTimeout(() => setFeedback(""), 2000);
  }

  async function copy() {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(value);
      report(true);
    } catch {
      report(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={copy}
        className="manager-tap inline-flex min-h-12 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-bold text-zinc-700 transition hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
      >
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </button>
      <span role="status" className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
        {feedback}
      </span>
    </span>
  );
}

export function MfaRecoveryCodeList({
  codes,
  dismissible = false,
}: {
  codes: string[];
  dismissible?: boolean;
}) {
  const [acknowledged, setAcknowledged] = useState(false);
  if (acknowledged) return null;

  return (
    <div className="rounded-xl border border-zinc-300 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-900">
      <p className="flex items-start gap-2 text-xs font-bold text-zinc-900 dark:text-zinc-100">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Kode pemulihan hanya ditampilkan sekali
      </p>
      <p className="mt-1 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
        Simpan di password manager atau tempat aman. Kode ini tidak akan ditampilkan lagi
        setelah halaman dimuat ulang atau pendaftaran dimulai ulang.
      </p>
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2" aria-label="Kode pemulihan MFA">
        {codes.map((code) => (
          <li key={code}>
            <code className="block rounded-lg border border-zinc-200 bg-white px-2.5 py-2 font-mono text-xs font-semibold tracking-wide text-zinc-800 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
              {code}
            </code>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <CopyButton value={codes.join("\n")} label="Salin semua kode" />
        {dismissible && (
          <button
            type="button"
            onClick={() => setAcknowledged(true)}
            className="manager-tap inline-flex min-h-12 items-center gap-1.5 rounded-lg px-3 text-xs font-bold text-zinc-900 hover:bg-zinc-200 focus-visible:ring-2 focus-visible:ring-zinc-500 focus-visible:outline-none dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Saya sudah menyimpannya
          </button>
        )}
      </div>
    </div>
  );
}

/** Shared one-time secret and recovery-code display for bootstrap and Settings enrollment. */
export default function MfaEnrollmentFields({ enrollment }: { enrollment: MfaEnrollment }) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-900">
        <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Kunci pendaftaran (secret)
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <code className="min-w-0 flex-1 break-all rounded-lg bg-zinc-100 px-2.5 py-2 font-mono text-xs font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-100">
            {enrollment.secret}
          </code>
          <CopyButton value={enrollment.secret} label="Salin kunci" />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <a
            href={enrollment.otpauth_uri}
            className="manager-tap inline-flex min-h-12 items-center rounded-lg bg-zinc-900 px-3 text-xs font-bold text-white hover:bg-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
          >
            Buka aplikasi autentikator
          </a>
          <CopyButton value={enrollment.otpauth_uri} label="Salin tautan otpauth" />
        </div>
      </div>
      <MfaRecoveryCodeList codes={enrollment.recovery_codes} />
    </div>
  );
}
