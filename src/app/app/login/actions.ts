"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient, type MfaBootstrapEnrollment } from "@/lib/proxy/client";
import { rateLimitDistributed, clientIp } from "@/lib/ratelimit";

export type SignInState = {
  step: "credentials" | "enroll" | "mfa";
  email: string;
  mfaToken: string | null;
  enrollmentToken: string | null;
  enrollment: MfaBootstrapEnrollment | null;
  expiresIn: number | null;
  error: string | null;
  message: string | null;
};

const MFA_CODE = /^(?:[0-9]{6}|[0-9a-fA-F]{16}|[0-9a-fA-F]{4}(?:-[0-9a-fA-F]{4}){3})$/;
const TOTP_CODE = /^[0-9]{6}$/;

function credentialsState(
  email: string,
  error: string | null = null,
  message: string | null = null
): SignInState {
  return {
    step: "credentials",
    email,
    mfaToken: null,
    enrollmentToken: null,
    enrollment: null,
    expiresIn: null,
    error,
    message,
  };
}

function mfaState(
  email: string,
  mfaToken: string,
  expiresIn: number,
  error: string | null = null
): SignInState {
  return {
    step: "mfa",
    email,
    mfaToken,
    enrollmentToken: null,
    enrollment: null,
    expiresIn,
    error,
    message: null,
  };
}

function enrollmentState(
  email: string,
  enrollment: MfaBootstrapEnrollment,
  expiresIn: number,
  error: string | null = null
): SignInState {
  return {
    step: "enroll",
    email,
    mfaToken: null,
    enrollmentToken: enrollment.enrollmentToken,
    enrollment,
    expiresIn,
    error,
    message: null,
  };
}

function challengeExpiresIn(formData: FormData): number {
  const value = Number(formData.get("expires_in") ?? 300);
  return Number.isFinite(value) && value > 0 ? value : 300;
}

export async function signIn(
  previous: SignInState,
  formData: FormData
): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const mfaToken = String(formData.get("mfaToken") ?? "").trim();
  const enrollmentToken = String(formData.get("enrollmentToken") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim().toLowerCase();
  const requestHeaders = await headers();
  const ip = clientIp(requestHeaders);
  const supabase = await createClient();

  if (enrollmentToken) {
    if (!previous.enrollment) {
      return credentialsState(email, "Pendaftaran MFA tidak ditemukan. Masuk lagi dari awal.");
    }
    if (!TOTP_CODE.test(code)) {
      return { ...previous, step: "enroll", error: "Masukkan kode 6 digit dari aplikasi autentikator." };
    }

    const rl = await rateLimitDistributed(`login-mfa-enroll:${ip}`, 5, 60_000);
    if (!rl.ok) {
      return {
        ...previous,
        step: "enroll",
        error: `Terlalu banyak percobaan. Coba lagi dalam ${rl.retryAfterSec} detik.`,
      };
    }

    const { error } = await supabase.auth.verifyMfaEnrollmentWithToken(enrollmentToken, code);
    if (error) {
      // The backend consumes this verification capability before checking the
      // code. Every failed exchange must restart with a fresh password login.
      return credentialsState(
        email,
        "Kode tidak valid atau tautan verifikasi sudah digunakan/kedaluwarsa. Masukkan email dan kata sandi lagi untuk mengulang pendaftaran."
      );
    }

    return credentialsState(
      email,
      null,
      "MFA aktif. Masuk kembali dengan email dan kata sandi, lalu masukkan kode autentikator."
    );
  }

  if (mfaToken) {
    if (!MFA_CODE.test(code)) {
      return mfaState(
        email,
        mfaToken,
        challengeExpiresIn(formData),
        "Masukkan kode 6 digit atau kode pemulihan yang valid."
      );
    }

    // The challenge is single-use. Rate-limit before sending it, but never
    // reuse a challenge after the backend has consumed it, even on a wrong code.
    const rl = await rateLimitDistributed(`login-mfa:${ip}`, 5, 60_000);
    if (!rl.ok) {
      return mfaState(
        email,
        mfaToken,
        challengeExpiresIn(formData),
        `Terlalu banyak percobaan. Coba lagi dalam ${rl.retryAfterSec} detik.`
      );
    }

    const { error } = await supabase.auth.verifyLoginMfa(mfaToken, code);
    if (error) {
      // AgentsProxy consumes the challenge before validating the code. Any
      // failed exchange therefore returns to password entry for a fresh challenge.
      if (error.status === 0 || error.status >= 500) {
        return credentialsState(
          email,
          "Verifikasi MFA gagal dan tantangan lama tidak bisa dipakai lagi. Masukkan email dan kata sandi untuk mencoba lagi."
        );
      }
      if (error.status === 429) {
        return credentialsState(
          email,
          "Terlalu banyak percobaan MFA. Masukkan email dan kata sandi untuk memulai percobaan baru."
        );
      }
      return credentialsState(
        email,
        "Kode tidak valid, kedaluwarsa, atau sudah digunakan. Masukkan email dan kata sandi lagi untuk mendapatkan tantangan baru."
      );
    }

    // redirect() throws internally — it must stay outside every try/catch.
    redirect("/app");
  }

  if (!email || !password) {
    return credentialsState(email, "Email dan kata sandi wajib diisi.");
  }

  // Brute-force guard: 5 attempts / minute / IP+email
  const rl = await rateLimitDistributed(`login:${ip}:${email}`, 5, 60_000);
  if (!rl.ok) {
    return credentialsState(
      email,
      `Terlalu banyak percobaan. Coba lagi dalam ${rl.retryAfterSec} detik.`
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // Never echo backend/provider details into the login form.
    if (error.status === 429) {
      return credentialsState(email, "Terlalu banyak percobaan. Coba lagi sebentar.");
    }
    if (error.status === 0 || error.status === 502 || error.status === 503 || error.status === 504) {
      return credentialsState(email, "Server sedang bermasalah. Coba lagi beberapa saat lagi.");
    }
    if (error.status === 403) {
      return credentialsState(
        email,
        "Login ditolak. Hubungi administrator jika akun Anda diwajibkan mengaktifkan MFA."
      );
    }
    return credentialsState(email, "Email atau kata sandi salah.");
  }

  if (!data) {
    return credentialsState(email, "Server sedang bermasalah. Coba lagi beberapa saat lagi.");
  }

  if ("mfaEnrollmentRequired" in data) {
    const started = await supabase.auth.enrollMfaWithToken(data.enrollmentToken);
    if (started.error || !started.data) {
      return credentialsState(
        email,
        "Pendaftaran MFA gagal atau tautan sudah kedaluwarsa. Masukkan email dan kata sandi lagi."
      );
    }
    return enrollmentState(email, started.data, data.expires_in ?? 300);
  }

  if ("mfaRequired" in data) {
    return mfaState(email, data.mfaToken, data.expires_in);
  }

  redirect("/app");
}
