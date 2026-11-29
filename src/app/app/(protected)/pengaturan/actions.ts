"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireOwnerPage } from "@/lib/guard";
import {
  ProxyError,
  clearSession,
  type MfaEnrollment,
  type MfaStatus,
} from "@/lib/proxy/client";

export type MfaIntent = "enroll" | "verify" | "recovery-codes" | "disable";

export type MfaSettingsState = {
  intent: MfaIntent | null;
  error: string | null;
  message: string | null;
  status: MfaStatus | null;
  enrollment: MfaEnrollment | null;
  recoveryCodes: string[] | null;
  completedAt: number | null;
};

const TOTP_CODE = /^[0-9]{6}$/;
const STEP_UP_CODE = /^(?:[0-9]{6}|[0-9a-fA-F]{16}|[0-9a-fA-F]{4}(?:-[0-9a-fA-F]{4}){3})$/;

function failure(
  previous: MfaSettingsState,
  intent: MfaIntent,
  error: string
): MfaSettingsState {
  // Keep one-time enrollment/recovery data visible after a validation error.
  // A new successful action explicitly replaces or clears it.
  return { ...previous, intent, error, message: null };
}

function mfaErrorMessage(error: unknown, intent: MfaIntent): string {
  if (!(error instanceof ProxyError)) {
    return "Tidak dapat menyelesaikan permintaan MFA. Coba lagi.";
  }
  if (error.status === 429) {
    return "Terlalu banyak percobaan. Coba lagi sebentar.";
  }
  if (error.status === 401) {
    if (error.message.toLowerCase().includes("recent authentication")) {
      return "Sesi login sudah lebih dari 15 menit. Keluar dan masuk kembali, lalu ulangi aksi MFA ini.";
    }
    if (intent === "verify" || intent === "recovery-codes" || intent === "disable") {
      return "Kode tidak valid atau sudah digunakan. Gunakan kode terbaru lalu coba lagi.";
    }
    return "Sesi berakhir. Masuk kembali sebelum mengatur MFA.";
  }
  if (error.status === 403) {
    return "Anda tidak memiliki izin untuk mengubah MFA.";
  }
  if (error.status === 409) {
    if (intent === "enroll") return "MFA sudah aktif. Muat ulang pengaturan.";
    if (intent === "verify") return "Pendaftaran MFA tidak ditemukan. Mulai pendaftaran ulang.";
    if (intent === "disable" && error.message.toLowerCase().includes("not enabled")) {
      return "MFA sudah nonaktif. Status pengaturan akan diperbarui; tidak perlu mengulang kode.";
    }
    return "Status MFA sudah berubah. Muat ulang pengaturan.";
  }
  if (error.status === 400) {
    return "Permintaan MFA tidak valid. Periksa kode lalu coba lagi.";
  }
  if (error.status === 0 || error.status >= 500) {
    return "Server MFA sedang bermasalah. Coba lagi beberapa saat lagi.";
  }
  return "Permintaan MFA ditolak. Coba lagi.";
}

function mutationFailure(
  previous: MfaSettingsState,
  intent: MfaIntent,
  error: unknown
): MfaSettingsState {
  if (
    error instanceof ProxyError &&
    error.status === 409 &&
    (intent === "verify" ||
      (intent === "disable" && error.message.toLowerCase().includes("not enabled")))
  ) {
    return {
      ...previous,
      intent,
      error: mfaErrorMessage(error, intent),
      message: null,
      status: { enabled: false, recovery_codes_remaining: 0 },
      enrollment: null,
      recoveryCodes: null,
      completedAt: null,
    };
  }
  return failure(previous, intent, mfaErrorMessage(error, intent));
}

export async function updateMfa(
  previous: MfaSettingsState,
  formData: FormData
): Promise<MfaSettingsState> {
  // Every action is a public Server Action entry point. Render-time gating is
  // not enough: re-check the session and owner role here, before any mutation.
  const supabase = await requireOwnerPage();
  const intent = String(formData.get("intent") ?? "") as MfaIntent;
  if (!["enroll", "verify", "recovery-codes", "disable"].includes(intent)) {
    return failure(previous, "enroll", "Aksi MFA tidak dikenali.");
  }

  const code = String(formData.get("code") ?? "").trim().toLowerCase();
  if (intent === "verify" && !TOTP_CODE.test(code)) {
    return failure(previous, intent, "Masukkan kode 6 digit dari aplikasi autentikator.");
  }
  if ((intent === "recovery-codes" || intent === "disable") && !STEP_UP_CODE.test(code)) {
    return failure(
      previous,
      intent,
      "Masukkan kode 6 digit atau kode pemulihan yang valid."
    );
  }

  if (intent === "verify") {
    try {
      await supabase.auth.verifyMfaEnrollment(code);
    } catch (error) {
      return mutationFailure(previous, intent, error);
    }
    // Successful verification revokes every staff session, including this one.
    // Clear the browser copy and never return a success state for a dead session.
    await clearSession();
    redirect("/app/login?notice=mfa_enrolled");
  }

  if (intent === "disable") {
    try {
      await supabase.auth.disableMfa(code);
    } catch (error) {
      return mutationFailure(previous, intent, error);
    }
    // Successful disable also revokes every staff session.
    await clearSession();
    redirect("/app/login?notice=mfa_disabled");
  }

  if (intent === "enroll") {
    try {
      const enrollment = await supabase.auth.enrollMfa();
      revalidatePath("/app/pengaturan");
      return {
        intent,
        error: null,
        message: "Pendaftaran MFA dibuat. Simpan kode pemulihan sebelum verifikasi.",
        status: {
          enabled: false,
          recovery_codes_remaining: enrollment.recovery_codes.length,
        },
        enrollment,
        recoveryCodes: null,
        completedAt: Date.now(),
      };
    } catch (error) {
      return mutationFailure(previous, intent, error);
    }
  }

  try {
    const recoveryCodes = await supabase.auth.regenerateMfaRecoveryCodes(code);
    revalidatePath("/app/pengaturan");
    return {
      intent,
      error: null,
      message: "Kode pemulihan baru dibuat. Kode lama sudah tidak berlaku.",
      status: { enabled: true, recovery_codes_remaining: recoveryCodes.length },
      enrollment: null,
      recoveryCodes,
      completedAt: Date.now(),
    };
  } catch (error) {
    return mutationFailure(previous, intent, error);
  }
}
