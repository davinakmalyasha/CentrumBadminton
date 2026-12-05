"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import {
  CircleAlert,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { signIn, type SignInState } from "./actions";
import MfaEnrollmentFields from "@/components/app/MfaEnrollmentFields";
import type { MfaBootstrapEnrollment } from "@/lib/proxy/client";

const initialState: SignInState = {
  step: "credentials",
  email: "",
  mfaToken: null,
  enrollmentToken: null,
  enrollment: null,
  expiresIn: null,
  error: null,
  message: null,
};

const MFA_INPUT_PATTERN = "(?:[0-9]{6}|[0-9a-fA-F]{16}|[0-9a-fA-F]{4}(?:-[0-9a-fA-F]{4}){3})";

/**
 * Staff login, monochrome to match the manager shell (zinc surfaces, black
 * primary actions). No brand-color accents and no decorative logo medallion:
 * the card is just the eyebrow, title, and the form. Error red is the only
 * chromatic color left — it carries meaning, not branding.
 */
const inputClass =
  "login-input w-full rounded-xl border border-zinc-700 bg-zinc-950/70 px-3 py-2.5 text-base text-zinc-50 placeholder:text-zinc-600 shadow-[inset_0_1px_2px_rgba(0,0,0,0.4)] transition focus:border-zinc-300 focus:ring-2 focus:ring-white/20 focus:outline-none";

function BootstrapEnrollmentPanel({
  enrollment,
  email,
  expiresIn,
  error,
  savedCodes,
  onSavedCodesChange,
}: {
  enrollment: MfaBootstrapEnrollment;
  email: string;
  expiresIn: number;
  error: string | null;
  savedCodes: boolean;
  onSavedCodesChange: (saved: boolean) => void;
}) {
  return (
    <>
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="enrollmentToken" value={enrollment.enrollmentToken} />
      <input type="hidden" name="expires_in" value={expiresIn} />

      <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-zinc-100">
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          Pendaftaran MFA wajib diselesaikan
        </p>
        <p className="mt-1 text-[12px] leading-relaxed text-zinc-400">
          Tambahkan akun ini ke aplikasi autentikator, simpan kode pemulihan, lalu verifikasi
          kode 6 digit. Tautan verifikasi sekali pakai dan berlaku sekitar {Math.max(1, Math.ceil(expiresIn / 60))} menit.
        </p>
      </div>

      <MfaEnrollmentFields enrollment={enrollment} />

      <div>
        <label htmlFor="bootstrap-mfa-code" className="mb-1.5 block text-sm font-medium text-zinc-300">
          Kode 6 digit dari aplikasi autentikator
        </label>
        <input
          id="bootstrap-mfa-code"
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
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "bootstrap-mfa-hint login-error" : "bootstrap-mfa-hint"}
          className={`${inputClass} font-mono tracking-widest`}
        />
        <p id="bootstrap-mfa-hint" className="mt-1.5 text-xs leading-relaxed text-zinc-500">
          Kode pemulihan tidak digunakan pada langkah ini. Jika verifikasi gagal, masukkan
          email dan kata sandi lagi untuk memulai pendaftaran baru.
        </p>
      </div>

      <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-zinc-300">
        <input
          type="checkbox"
          checked={savedCodes}
          onChange={(event) => onSavedCodesChange(event.target.checked)}
          className="mt-0.5 h-4 w-4 accent-zinc-100"
        />
        Saya sudah menyimpan kode pemulihan di tempat yang aman.
      </label>
      {!savedCodes && (
        <p className="text-[11px] text-zinc-500">Centang kotak di atas setelah kode pemulihan tersimpan.</p>
      )}
    </>
  );
}

export default function LoginClient({
  sessionNotice = null,
}: {
  sessionNotice?: string | null;
}) {
  const [state, formAction, pending] = useActionState(signIn, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [acknowledgedEnrollmentToken, setAcknowledgedEnrollmentToken] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const formTitleRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(state.step);
  const isMfa = state.step === "mfa";
  const isEnroll = state.step === "enroll";
  const enrollmentAcknowledged =
    isEnroll &&
    state.enrollment !== null &&
    acknowledgedEnrollmentToken === state.enrollment.enrollmentToken;

  useEffect(() => {
    if (previousStep.current === state.step) return;
    if (state.step === "mfa") codeRef.current?.focus();
    else if (state.step === "enroll") formTitleRef.current?.focus();
    else emailRef.current?.focus();
    previousStep.current = state.step;
  }, [state.step]);

  useEffect(() => {
    if (state.error) errorRef.current?.focus();
  }, [state.error]);

  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden bg-zinc-950 px-4 py-10">
      {/* ---- ambient background (decorative only, monochrome) ---- */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_40%,black,transparent)]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(255,255,255,0.07),transparent)]" />
      </div>

      <div className="login-enter relative w-full max-w-sm">
        {/* ---- card ---- */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/80 shadow-[0_24px_80px_-16px_rgba(0,0,0,0.8)] backdrop-blur-xl">
          <div className="px-6 pt-7 pb-6 sm:px-7">
            {/* header */}
            <div className="mb-5 text-center">
              <p className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold tracking-widest text-zinc-300 uppercase">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Portal Staff
              </p>
              <h1 className="text-xl font-bold tracking-tight text-white">
                Centrum Badminton Arena
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                Masuk untuk mengelola booking &amp; pembayaran
              </p>
            </div>

            <div className="mb-4 flex items-center justify-between text-[11px] font-semibold">
              <span className="text-zinc-400">Langkah {isMfa || isEnroll ? 2 : 1} dari 2</span>
              <span className={isMfa || isEnroll ? "text-zinc-100" : "text-zinc-500"} aria-current={isMfa || isEnroll ? "step" : undefined}>
                {isEnroll ? "Siapkan MFA" : isMfa ? "Verifikasi MFA" : "Email & kata sandi"}
              </span>
            </div>

            <form
              action={formAction}
              aria-labelledby="login-form-title"
              className="space-y-4"
            >
              <h2
                ref={formTitleRef}
                id="login-form-title"
                tabIndex={-1}
                className="text-sm font-bold text-white focus:outline-none"
              >
                {isEnroll ? "Siapkan autentikasi dua langkah" : isMfa ? "Verifikasi dua langkah" : "Masuk ke akun"}
              </h2>

              {sessionNotice && (
                <p role="status" className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3 text-[13px] font-semibold text-zinc-200">
                  {sessionNotice}
                </p>
              )}

              {state.message && (
                <p role="status" className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3 text-[13px] font-semibold text-zinc-200">
                  {state.message}
                </p>
              )}

              {isEnroll && state.enrollment ? (
                <BootstrapEnrollmentPanel
                  key={state.enrollment.enrollmentToken}
                  enrollment={state.enrollment}
                  email={state.email}
                  expiresIn={state.expiresIn ?? 300}
                  error={state.error}
                  savedCodes={enrollmentAcknowledged}
                  onSavedCodesChange={(saved) =>
                    setAcknowledgedEnrollmentToken(
                      saved && state.enrollment ? state.enrollment.enrollmentToken : null
                    )
                  }
                />
              ) : isMfa ? (
                <>
                  <input type="hidden" name="email" value={state.email} />
                  <input type="hidden" name="mfaToken" value={state.mfaToken ?? ""} />
                  <input type="hidden" name="expires_in" value={state.expiresIn ?? 300} />

                  <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-3">
                    <p className="flex items-center gap-2 text-[13px] font-semibold text-zinc-100">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      Kode autentikasi diperlukan
                    </p>
                    <p className="mt-1 text-[12px] leading-relaxed text-zinc-400">
                      Gunakan kode 6 digit dari aplikasi autentikator atau salah satu kode pemulihan.
                      Tantangan ini sekali pakai dan berlaku sekitar {Math.max(1, Math.ceil((state.expiresIn ?? 300) / 60))} menit.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="mfa-code"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      Kode 6 digit atau kode pemulihan
                    </label>
                    <div className="group relative">
                      <ShieldCheck
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3 h-[18px] w-[18px] -translate-y-1/2 text-zinc-500 transition-colors group-focus-within:text-zinc-100"
                      />
                      <input
                        ref={codeRef}
                        id="mfa-code"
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
                        pattern={MFA_INPUT_PATTERN}
                        enterKeyHint="done"
                        placeholder="123456"
                        onChange={(event) => {
                          event.currentTarget.value = event.currentTarget.value.toLowerCase();
                        }}
                        aria-invalid={Boolean(state.error)}
                        aria-describedby={state.error ? "mfa-code-hint login-error" : "mfa-code-hint"}
                        className={`${inputClass} pl-10 font-mono tracking-wider`}
                      />
                    </div>
                    <p id="mfa-code-hint" className="mt-1.5 text-xs leading-relaxed text-zinc-500">
                      Kode pemulihan memiliki format xxxx-xxxx-xxxx-xxxx. Bila verifikasi gagal,
                      masukkan email dan kata sandi lagi untuk membuat tantangan baru.
                    </p>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="email"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      Email
                    </label>
                    <div className="group relative">
                      <Mail
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3 h-[18px] w-[18px] -translate-y-1/2 text-zinc-500 transition-colors group-focus-within:text-zinc-100"
                      />
                      <input
                        ref={emailRef}
                        id="email"
                        name="email"
                        type="email"
                        autoComplete="username"
                        autoCorrect="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        defaultValue={state.email}
                        placeholder="nama@email.com"
                        enterKeyHint="next"
                        aria-invalid={Boolean(state.error)}
                        aria-describedby={state.error ? "login-error" : undefined}
                        className={`${inputClass} pl-10`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="password"
                      className="mb-1.5 block text-sm font-medium text-zinc-300"
                    >
                      Kata Sandi
                    </label>
                    <div className="group relative">
                      <Lock
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3 h-[18px] w-[18px] -translate-y-1/2 text-zinc-500 transition-colors group-focus-within:text-zinc-100"
                      />
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        placeholder="••••••••"
                        enterKeyHint="done"
                        aria-invalid={Boolean(state.error)}
                        aria-describedby={
                          state.error
                            ? `login-error${capsOn ? " caps-hint" : ""}`
                            : capsOn
                              ? "caps-hint"
                              : undefined
                        }
                        onKeyUp={(e) => {
                          const caps =
                            typeof e.getModifierState === "function" &&
                            e.getModifierState("CapsLock");
                          setCapsOn(caps);
                        }}
                        onKeyDown={(e) => {
                          if (
                            e.key === "CapsLock" &&
                            typeof e.getModifierState === "function"
                          ) {
                            setCapsOn(e.getModifierState("CapsLock"));
                          }
                        }}
                        onBlur={() => setCapsOn(false)}
                        className={`${inputClass} pr-11 pl-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-pressed={showPassword}
                        aria-label={
                          showPassword
                            ? "Sembunyikan kata sandi"
                            : "Tampilkan kata sandi"
                        }
                        title={
                          showPassword
                            ? "Sembunyikan kata sandi"
                            : "Tampilkan kata sandi"
                        }
                        className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg p-2 text-zinc-500 transition hover:bg-white/5 hover:text-zinc-200 focus-visible:ring-2 focus-visible:ring-white/40 focus-visible:outline-none active:scale-95"
                      >
                        {showPassword ? (
                          <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                        ) : (
                          <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                        )}
                      </button>
                    </div>

                    {capsOn && (
                      <p
                        id="caps-hint"
                        className="login-fade-in mt-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-400"
                        role="status"
                      >
                        <CircleAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        Caps Lock aktif — periksa huruf besar/kecil.
                      </p>
                    )}
                  </div>
                </>
              )}

              {state.error && (
                <div
                  ref={errorRef}
                  key={state.error}
                  id="login-error"
                  role="alert"
                  aria-live="polite"
                  tabIndex={-1}
                  className="login-shake flex items-start gap-2.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-3 shadow-[0_8px_24px_-12px_rgba(239,68,68,0.5)] focus:outline-none focus:ring-2 focus:ring-red-400/50"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-red-500/15">
                    <CircleAlert
                      className="h-4 w-4 text-red-400"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-red-300">
                      {isEnroll ? "Pendaftaran gagal" : isMfa ? "Verifikasi gagal" : "Login gagal"}
                    </span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-red-400/90">
                      {state.error}
                    </span>
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={pending || (isEnroll && !enrollmentAcknowledged)}
                className="relative min-h-12 w-full rounded-xl bg-white px-4 py-2.5 font-semibold text-zinc-950 shadow-[0_12px_30px_-12px_rgba(255,255,255,0.35),inset_0_1px_0_rgba(255,255,255,0.6)] transition hover:bg-zinc-200 focus-visible:ring-2 focus-visible:ring-zinc-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-900 focus-visible:outline-none active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="relative flex items-center justify-center gap-2">
                  {pending ? (
                    <>
                      <LoaderCircle
                        className="h-[18px] w-[18px] animate-spin"
                        aria-hidden="true"
                      />
                      Memproses…
                    </>
                  ) : (
                    <>
                      {isMfa || isEnroll ? (
                        <ShieldCheck
                          className="h-[18px] w-[18px] transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      ) : (
                        <LogIn
                          className="h-[18px] w-[18px] transition-transform group-hover:translate-x-0.5"
                          aria-hidden="true"
                        />
                      )}
                      {isEnroll ? "Aktifkan MFA" : isMfa ? "Verifikasi & Masuk" : "Masuk"}
                    </>
                  )}
                </span>
              </button>
            </form>

            {/* trust row */}
            <div className="mt-5 flex items-center justify-center gap-1.5 text-xs text-zinc-500">
              <ShieldCheck
                className="h-3.5 w-3.5"
                aria-hidden="true"
              />
              <span>Sesi 7 hari · Khusus staff &amp; owner</span>
            </div>
          </div>
        </div>

        {/* footer meta */}
        <div className="mt-5 flex items-center justify-center gap-1.5 text-center text-xs text-zinc-500">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <p>Buka setiap hari 07.00–23.00 WIB · Centrum Badminton Arena</p>
        </div>
      </div>
    </main>
  );
}
