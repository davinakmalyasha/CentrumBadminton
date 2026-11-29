"use client";

import { useRef, useState } from "react";
import { useActionState } from "react";
import {
  KeyRound,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
} from "lucide-react";
import {
  updateMfa,
  type MfaSettingsState,
} from "@/app/app/(protected)/pengaturan/actions";
import type { MfaEnrollment, MfaStatus } from "@/lib/proxy/client";
import MfaEnrollmentFields, {
  MfaRecoveryCodeList,
} from "@/components/app/MfaEnrollmentFields";

const STEP_UP_PATTERN = "(?:[0-9]{6}|[0-9a-fA-F]{16}|[0-9a-fA-F]{4}(?:-[0-9a-fA-F]{4}){3})";

const field =
  "min-h-12 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";
const primary =
  "manager-tap inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-2.5 text-xs font-black text-white transition hover:bg-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white";

function EnrollmentPanel({
  enrollment,
  pending,
  formAction,
}: {
  enrollment: MfaEnrollment;
  pending: boolean;
  formAction: (formData: FormData) => void;
}) {
  const [savedCodes, setSavedCodes] = useState(false);

  return (
    <div className="space-y-3 rounded-xl border border-orange-300 bg-orange-50/60 p-3 dark:border-orange-900 dark:bg-orange-950/20">
      <div>
        <h3 className="text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
          Aktifkan MFA di aplikasi autentikator
        </h3>
        <p className="mt-1 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
          Buka tautan di perangkat yang sama, atau salin kunci ke aplikasi seperti
          Microsoft Authenticator, Google Authenticator, atau 1Password.
        </p>
      </div>

      <MfaEnrollmentFields enrollment={enrollment} />

      <form action={formAction} method="post" className="space-y-3">
        <input type="hidden" name="intent" value="verify" />
        <div>
          <label htmlFor="mfa-enrollment-code" className="mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-200">
            Kode 6 digit dari aplikasi autentikator
          </label>
          <input
            id="mfa-enrollment-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoCorrect="off"
            spellCheck={false}
            required
            minLength={6}
            maxLength={6}
            pattern="[0-9]{6}"
            enterKeyHint="done"
            placeholder="123456"
            onChange={(event) => {
              event.currentTarget.value = event.currentTarget.value.toLowerCase();
            }}
            className={`${field} font-mono tracking-widest`}
          />
        </div>
        <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
          <input
            type="checkbox"
            checked={savedCodes}
            onChange={(event) => setSavedCodes(event.target.checked)}
            className="mt-0.5 h-4 w-4 accent-orange-600"
          />
          Saya sudah menyimpan kode pemulihan di tempat yang aman.
        </label>
        <button type="submit" disabled={pending || !savedCodes} className={primary}>
          {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldCheck className="h-4 w-4" aria-hidden="true" />}
          Aktifkan MFA
        </button>
        {!savedCodes && (
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Centang kotak di atas setelah kode pemulihan tersimpan.
          </p>
        )}
      </form>
    </div>
  );
}

export default function MfaSettings({
  initialStatus,
  initialError = null,
}: {
  initialStatus: MfaStatus | null;
  initialError?: string | null;
}) {
  const initialState: MfaSettingsState = {
    intent: null,
    error: null,
    message: null,
    status: initialStatus,
    enrollment: null,
    recoveryCodes: null,
    completedAt: null,
  };
  const [state, formAction, pending] = useActionState(updateMfa, initialState);
  const [disableDialogOpen, setDisableDialogOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const status = state.status ?? initialStatus;
  const disableDialogVisible = status?.enabled === true && disableDialogOpen;

  function openDisableDialog() {
    setDisableDialogOpen(true);
    dialogRef.current?.showModal();
  }

  return (
    <section
      aria-labelledby="mfa-settings-title"
      className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="mfa-settings-title" className="flex items-center gap-2 text-sm font-extrabold text-zinc-900 dark:text-zinc-50">
            <ShieldCheck className="h-4 w-4" /> Autentikasi Dua Langkah (MFA)
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            Khusus owner. Lindungi akun dengan kode sekali pakai dari aplikasi autentikator.
            Pendaftaran, verifikasi, regenerasi kode pemulihan, dan nonaktifasi MFA hanya dapat
            dilakukan dalam 15 menit setelah login. Jika diminta, keluar lalu masuk kembali.
          </p>
        </div>
        {status && (
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black ${
              status.enabled
                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
            }`}
          >
            {status.enabled ? <ShieldCheck className="h-3 w-3" aria-hidden="true" /> : <ShieldOff className="h-3 w-3" aria-hidden="true" />}
            {status.enabled ? "Aktif" : "Belum aktif"}
          </span>
        )}
      </div>

      {state.message && (
        <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
          {state.message}
        </p>
      )}
      {state.error && !(disableDialogVisible && state.intent === "disable") && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
          {state.error}
        </p>
      )}

      {!status && !state.enrollment && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/30">
          <p className="text-xs font-bold text-red-700 dark:text-red-300">Status MFA tidak dapat dimuat</p>
          <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{initialError ?? "Coba muat ulang halaman."}</p>
        </div>
      )}

      {status?.enabled ? (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl bg-zinc-100 p-3 dark:bg-zinc-800">
            <p className="text-xs font-bold text-zinc-800 dark:text-zinc-100">
              {status.recovery_codes_remaining} kode pemulihan tersisa
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
              {status.recovery_codes_remaining <= 2
                ? "Sisa kode pemulihan hampir habis. Buat kode baru sekarang."
                : "Setiap kode pemulihan hanya dapat digunakan satu kali."}
            </p>
          </div>

          <form action={formAction} method="post" className="space-y-3 rounded-xl border border-zinc-200 p-3 dark:border-zinc-700">
            <input type="hidden" name="intent" value="recovery-codes" />
            <div>
              <h3 className="text-xs font-extrabold text-zinc-900 dark:text-zinc-50">Buat kode pemulihan baru</h3>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                Konfirmasi dengan kode autentikator saat ini atau kode pemulihan. Semua kode
                pemulihan lama akan langsung tidak berlaku.
              </p>
            </div>
            <div>
              <label htmlFor="mfa-recovery-code" className="mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-200">
                Kode autentikator atau kode pemulihan
              </label>
              <input
                id="mfa-recovery-code"
                name="code"
                type="text"
                inputMode="text"
                autoComplete="one-time-code"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                required
                minLength={6}
                maxLength={19}
                pattern={STEP_UP_PATTERN}
                placeholder="123456"
                onChange={(event) => {
                  event.currentTarget.value = event.currentTarget.value.toLowerCase();
                }}
                className={`${field} font-mono tracking-wide`}
              />
            </div>
            <button type="submit" disabled={pending} className={primary}>
              {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
              Buat Kode Pemulihan Baru
            </button>
          </form>

          <button
            type="button"
            onClick={openDisableDialog}
            className="manager-tap inline-flex min-h-12 items-center gap-2 rounded-xl border border-red-200 px-4 text-xs font-bold text-red-600 transition hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <ShieldOff className="h-4 w-4" aria-hidden="true" />
            Nonaktifkan MFA
          </button>

          <dialog
            ref={dialogRef}
            aria-labelledby="disable-mfa-title"
            aria-describedby="disable-mfa-description"
            onClose={() => setDisableDialogOpen(false)}
            className="m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-zinc-200 bg-white p-5 text-zinc-900 shadow-2xl backdrop:bg-zinc-950/60 backdrop:backdrop-blur-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          >
            <form action={formAction} method="post" className="space-y-4">
              <input type="hidden" name="intent" value="disable" />
              <div>
                <h3 id="disable-mfa-title" className="text-base font-extrabold">Nonaktifkan MFA?</h3>
                <p id="disable-mfa-description" className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                  Akun hanya akan dilindungi kata sandi setelah MFA dinonaktifkan.
                  Konfirmasi dengan kode autentikator saat ini atau kode pemulihan.
                </p>
              </div>
              {state.intent === "disable" && state.error && (
                <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                  {state.error}
                </p>
              )}
              <div>
                <label htmlFor="mfa-disable-code" className="mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-200">
                  Kode autentikator atau kode pemulihan
                </label>
                <input
                  id="mfa-disable-code"
                  name="code"
                  type="text"
                  inputMode="text"
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  minLength={6}
                  maxLength={19}
                  pattern={STEP_UP_PATTERN}
                  placeholder="123456"
                  onChange={(event) => {
                    event.currentTarget.value = event.currentTarget.value.toLowerCase();
                  }}
                  className={`${field} font-mono tracking-wide`}
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  autoFocus
                  onClick={() => dialogRef.current?.close()}
                  className="manager-tap inline-flex min-h-12 items-center rounded-xl border border-zinc-200 px-4 text-xs font-bold text-zinc-700 hover:bg-zinc-100 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pending}
                  className="manager-tap inline-flex min-h-12 items-center gap-2 rounded-xl bg-red-600 px-4 text-xs font-bold text-white hover:bg-red-700 focus-visible:ring-2 focus-visible:ring-red-400 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ShieldOff className="h-4 w-4" aria-hidden="true" />}
                  Nonaktifkan MFA
                </button>
              </div>
            </form>
          </dialog>
        </div>
      ) : status ? (
        <div className="mt-4 space-y-3">
          {status.recovery_codes_remaining > 0 && (
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
              Pendaftaran sebelumnya belum selesai. Mulai pendaftaran ulang untuk membuat
              kunci dan kode pemulihan baru.
            </p>
          )}
          {!state.enrollment && (
            <form action={formAction} method="post">
              <input type="hidden" name="intent" value="enroll" />
              <button type="submit" disabled={pending} className={primary}>
                {pending ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />}
                {status.recovery_codes_remaining > 0 ? "Mulai Pendaftaran Ulang" : "Aktifkan MFA"}
              </button>
            </form>
          )}
        </div>
      ) : null}

      {state.enrollment && (
        <div className="mt-4">
          <EnrollmentPanel
            key={state.completedAt}
            enrollment={state.enrollment}
            pending={pending}
            formAction={formAction}
          />
        </div>
      )}

      {state.recoveryCodes && (
        <div className="mt-4" key={`recovery-${state.completedAt}`}>
          <MfaRecoveryCodeList codes={state.recoveryCodes} dismissible />
        </div>
      )}
    </section>
  );
}
