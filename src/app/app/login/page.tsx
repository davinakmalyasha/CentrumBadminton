import LoginClient from "./LoginClient";

const SESSION_NOTICES = {
  mfa_enrolled:
    "MFA telah diaktifkan dan semua sesi lama dicabut. Masuk kembali dengan email dan kata sandi.",
  mfa_disabled:
    "MFA telah dinonaktifkan dan semua sesi lama dicabut. Masuk kembali untuk melanjutkan.",
} as const;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string | string[] }>;
}) {
  const { notice } = await searchParams;
  const value = Array.isArray(notice) ? notice[0] : notice;
  const sessionNotice =
    value === "mfa_enrolled" || value === "mfa_disabled" ? SESSION_NOTICES[value] : null;

  return <LoginClient sessionNotice={sessionNotice} />;
}
