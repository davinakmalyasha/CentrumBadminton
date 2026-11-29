"use client";

import { useEffect, useState } from "react";
import { useActionState, useTransition } from "react";
import { Eye, EyeOff, Plus, Save, Users, Wallet } from "lucide-react";
import {
  applyVenueHours,
  createPricingRule,
  createStaff,
  upsertCourt,
  type ActionState,
} from "@/app/app/(protected)/actions";

const initial: ActionState = { error: null };
const STEP_UP_PATTERN = "(?:[0-9]{6}|[0-9a-fA-F]{16}|[0-9a-fA-F]{4}(?:-[0-9a-fA-F]{4}){3})";

const field =
  "min-h-[44px] min-w-0 w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100";
const label =
  "mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400";

/**
 * A success banner must not stay on screen forever. The wrapped server action
 * marks a fresh timestamp, and a timeout clears it again (each later success
 * creates a new timestamp, resetting the timer).
 */
function useAutoClear(): { saved: boolean; markSaved: () => void } {
  const [savedAt, setSavedAt] = useState(0);
  useEffect(() => {
    if (!savedAt) return;
    const timer = setTimeout(() => setSavedAt(0), 4000);
    return () => clearTimeout(timer);
  }, [savedAt]);
  return {
    saved: savedAt > 0,
    markSaved: () => setSavedAt(Date.now()),
  };
}

export function NewCourtForm() {
  const { saved, markSaved } = useAutoClear();
  const [state, formAction, pending] = useActionState(
    async (prev: ActionState, formData: FormData) => {
      const next = await upsertCourt(prev, formData);
      if (next.ok) markSaved();
      return next;
    },
    initial
  );

  return (
    <form action={formAction} className="flex items-end gap-2">
      <input type="hidden" name="court_id" value="" />
      <input type="hidden" name="sort_order" value={9} />
      <div className="min-w-0 flex-1">
        <label htmlFor="ncname" className={label}>
          Tambah lapangan baru
        </label>
        <input id="ncname" name="name" required placeholder="cth. Lapangan 3 (VIP)" className={field} />
        {state.error && (
          <p role="alert" className="mt-1 text-[10px] font-semibold text-red-500 dark:text-red-400">{state.error}</p>
        )}
        {saved && (
          <p role="status" className="mt-1 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">Lapangan ditambahkan</p>
        )}
      </div>
      <button
        type="submit"
        disabled={pending}
        aria-label="Tambah lapangan"
        title="Tambah lapangan"
        className="manager-tap flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white transition hover:bg-zinc-700 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </button>
    </form>
  );
}

export function RenameCourtForm({
  courtId,
  name,
  sortOrder,
}: {
  courtId: string;
  name: string;
  sortOrder: number;
}) {
  // The action state was discarded, so a failed rename reported nothing:
  // the input reverted and the row looked untouched, indistinguishable
  // from a page that simply had not revalidated yet.
  const [state, formAction, pending] = useActionState(upsertCourt, initial);

  return (
    <form action={formAction} className="flex flex-1 flex-col items-start gap-1">
      <div className="flex w-full items-center gap-1.5">
        <input type="hidden" name="court_id" value={courtId} />
        {/* Preserve the court's position — renaming must not reorder it */}
        <input type="hidden" name="sort_order" value={sortOrder} />
        <input
          name="name"
          defaultValue={name}
          required
          aria-label={`Nama lapangan (${name})`}
          className="min-h-[44px] min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-zinc-900 hover:border-zinc-200 focus:border-zinc-500 focus:bg-white focus:outline-none dark:text-zinc-50 dark:hover:border-zinc-700 dark:focus:bg-zinc-800"
        />
        <button
          type="submit"
          disabled={pending}
          title="Simpan nama"
          aria-label={`Simpan nama lapangan ${name}`}
          className="manager-tap manager-rename-save flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-zinc-200 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:text-zinc-300 dark:hover:bg-zinc-700"
        >
          {pending ? "…" : <Save className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-[10px] font-semibold text-red-500 dark:text-red-400">
          {state.error}
        </p>
      )}
    </form>
  );
}

/**
 * Venue opening hours — the single owner control.
 *
 * These used to be two independent settings with two different defaults
 * (facilities 06:00-22:00, pricing rules 07:00-23:00). The booking form
 * offers its slots from the pricing rule while the backend enforces the
 * facility hours, so a 22:30 slot could be quoted, priced, and then
 * refused at insert. Editing one table just moved the disagreement into
 * the other, so this writes both.
 */
export function VenueHoursFields({
  openTime,
  closeTime,
}: {
  openTime: string;
  closeTime: string;
}) {
  const { saved, markSaved } = useAutoClear();
  const [state, formAction, pending] = useActionState(
    async (prev: ActionState, formData: FormData) => {
      const next = await applyVenueHours(prev, formData);
      if (next.ok) markSaved();
      return next;
    },
    initial
  );

  return (
    <form
      action={formAction}
      className="mb-3 space-y-3 rounded-xl border border-zinc-300 bg-white p-3 dark:border-zinc-700 dark:bg-zinc-800"
    >
      <p className="text-[11px] font-bold text-zinc-700 dark:text-zinc-200">
        Jam operasional
      </p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor="vh-open" className={label}>
            Buka
          </label>
          <input
            id="vh-open"
            name="open_time"
            type="time"
            defaultValue={openTime}
            required
            className={field}
          />
        </div>
        <div>
          <label htmlFor="vh-close" className={label}>
            Tutup
          </label>
          <input
            id="vh-close"
            name="close_time"
            type="time"
            defaultValue={closeTime}
            required
            className={field}
          />
        </div>
      </div>
      <p className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
        Berlaku untuk semua lapangan sekaligus, supaya tidak ada slot yang bisa
        dipilih tapi ditolak saat disimpan.
      </p>
      {state.error && (
        <p role="alert" className="text-xs font-semibold text-red-500 dark:text-red-400">
          {state.error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          Jam operasional tersimpan
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="manager-tap inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 py-2 text-xs font-black text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
      >
        {pending ? "Menyimpan…" : "Simpan Jam Operasional"}
      </button>
    </form>
  );
}

export function PricingRuleForm({ nextMonth }: { nextMonth: string }) {
  const { saved, markSaved } = useAutoClear();
  const [state, formAction, pending] = useActionState(
    async (prev: ActionState, formData: FormData) => {
      const next = await createPricingRule(prev, formData);
      if (next.ok) markSaved();
      return next;
    },
    initial
  );

  return (
      <form action={formAction} className="space-y-3 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-900">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="pvf" className={label}>
            Berlaku dari
          </label>
          <input
            id="pvf"
            type="date"
            name="valid_from"
            defaultValue={`${nextMonth}-01`}
            required
            className={field}
          />
        </div>
        <div>
          <label htmlFor="ppd" className={label}>
            Harga siang
          </label>
          <input id="ppd" name="price_day" inputMode="numeric" placeholder="40000" required className={field} />
        </div>
        <div>
          <label htmlFor="ppe" className={label}>
            Harga malam
          </label>
          <input id="ppe" name="price_evening" inputMode="numeric" placeholder="50000" required className={field} />
        </div>
      </div>
      <p className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
        Aturan baru berlaku sejak tanggal tersebut, dan menggantikan yang lama. Jam
        buka/tutup mengikuti <span className="font-semibold">Jam Operasional</span>{" "}
        di atas.
      </p>
      {state.error && <p role="alert" className="text-xs font-semibold text-red-500 dark:text-red-400">{state.error}</p>}
      {saved && <p role="status" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">Aturan tersimpan</p>}
      <button
        type="submit"
        disabled={pending}
        className="manager-tap inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 py-2 text-xs font-black text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
      >
        {pending ? (
          "Menyimpan…"
        ) : (
          <>
            <Wallet className="h-3.5 w-3.5" />
            Simpan Aturan Harga Baru
          </>
        )}
      </button>
    </form>
  );
}

export function NewStaffForm({ mfaEnabled }: { mfaEnabled: boolean }) {
  const [state, setState] = useState(initial);
  const [pending, startTransition] = useTransition();
  const [showPassword, setShowPassword] = useState(false);
  const { saved, markSaved } = useAutoClear();
  const [values, setValues] = useState({
    full_name: "",
    phone: "",
    email: "",
    password: "",
    code: "",
  });
  const showMfaCode = mfaEnabled || state.mfaRequired === true;

  function update(name: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  function formAction(formData: FormData) {
    startTransition(async () => {
      const next = await createStaff(state, formData);
      if (next.clearMfaCode) {
        setValues((current) => ({ ...current, code: "" }));
      }
      if (next.ok) markSaved();
      setState(next);
    });
  }

  return (
    <form
      action={formAction}
      className="space-y-3 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-900"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor="sfname" className={label}>
            Nama lengkap
          </label>
          <input
            id="sfname"
            name="full_name"
            required
            placeholder="cth. Rizky"
            value={values.full_name}
            onChange={(event) => update("full_name", event.target.value)}
            className={field}
          />
        </div>
        <div>
          <label htmlFor="sfphone" className={label}>
            No. WhatsApp
          </label>
          <input
            id="sfphone"
            name="phone"
            inputMode="numeric"
            placeholder="0812…"
            value={values.phone}
            onChange={(event) => update("phone", event.target.value)}
            className={field}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor="sfemail" className={label}>
            Email login
          </label>
          <input
            id="sfemail"
            type="email"
            name="email"
            required
            placeholder="pegawai@centrum.id"
            value={values.email}
            onChange={(event) => update("email", event.target.value)}
            className={field}
          />
        </div>
        <div>
          <label htmlFor="sfpass" className={label}>
            Password (min. 8 byte UTF-8)
          </label>
          <div className="relative">
            <input
              id="sfpass"
              type={showPassword ? "text" : "password"}
              name="password"
              required
              autoComplete="new-password"
              value={values.password}
              onChange={(event) => update("password", event.target.value)}
              className={`${field} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((shown) => !shown)}
              aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              aria-pressed={showPassword}
              title={showPassword ? "Sembunyikan password" : "Tampilkan password"}
              className="manager-tap absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-zinc-500 transition hover:text-zinc-800 focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:outline-none dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>

      {showMfaCode && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 dark:border-orange-900 dark:bg-orange-950/30">
          <label htmlFor="sf-mfa-code" className="mb-1 block text-xs font-bold text-orange-900 dark:text-orange-200">
            Kode MFA owner
          </label>
          <p className="mb-2 text-[11px] leading-relaxed text-orange-800 dark:text-orange-300/90">
            Masukkan kode autentikator saat ini atau kode pemulihan. Data akun di atas tetap
            tersimpan bila kode perlu diperbaiki.
          </p>
          <input
            id="sf-mfa-code"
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
            value={values.code}
            onChange={(event) => update("code", event.target.value.toLowerCase())}
            aria-invalid={Boolean(state.error && state.mfaRequired)}
            aria-describedby={state.error && state.mfaRequired ? "sf-mfa-error" : undefined}
            className={`${field} font-mono tracking-wide`}
          />
        </div>
      )}

      {state.error && (
        <p
          id={state.mfaRequired ? "sf-mfa-error" : undefined}
          role="alert"
          className="text-xs font-semibold text-red-500 dark:text-red-400"
        >
          {state.error}
        </p>
      )}
      {saved && (
        <p role="status" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          Akun pegawai dibuat — bagikan email &amp; password ke staf.
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="manager-tap inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-900 py-2 text-xs font-black text-white transition hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
      >
        {pending ? (
          "Membuat akun…"
        ) : (
          <>
            <Users className="h-3.5 w-3.5" />
            {showMfaCode ? "Verifikasi & Buat Akun" : "Buat Akun Pegawai"}
          </>
        )}
      </button>
    </form>
  );
}
