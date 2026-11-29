import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  updateMfa,
  type MfaSettingsState,
} from "@/app/app/(protected)/pengaturan/actions";
import { ProxyError, type MfaEnrollment } from "@/lib/proxy/client";

const mocks = vi.hoisted(() => ({
  requireOwnerPage: vi.fn(),
  revalidatePath: vi.fn(),
  clearSession: vi.fn(),
  redirect: vi.fn(),
  enrollMfa: vi.fn(),
  verifyMfaEnrollment: vi.fn(),
  regenerateMfaRecoveryCodes: vi.fn(),
  disableMfa: vi.fn(),
}));

vi.mock("@/lib/guard", () => ({ requireOwnerPage: mocks.requireOwnerPage }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/proxy/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/proxy/client")>();
  return { ...actual, clearSession: mocks.clearSession };
});

const enrollment: MfaEnrollment = {
  secret: "ABCDEF",
  otpauth_uri: "otpauth://totp/AgentsProxy:owner@example.com?secret=ABCDEF",
  recovery_codes: ["aaaa-aaaa-aaaa-aaaa", "bbbb-bbbb-bbbb-bbbb"],
};

function initialState(): MfaSettingsState {
  return {
    intent: null,
    error: null,
    message: null,
    status: { enabled: false, recovery_codes_remaining: 0 },
    enrollment: null,
    recoveryCodes: null,
    completedAt: null,
  };
}

function form(intent: string, code?: string): FormData {
  const data = new FormData();
  data.set("intent", intent);
  if (code !== undefined) data.set("code", code);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.clearSession.mockResolvedValue(undefined);
  mocks.redirect.mockImplementation((path: string) => {
    throw new Error(`REDIRECT:${path}`);
  });
  mocks.requireOwnerPage.mockResolvedValue({
    auth: {
      enrollMfa: mocks.enrollMfa,
      verifyMfaEnrollment: mocks.verifyMfaEnrollment,
      regenerateMfaRecoveryCodes: mocks.regenerateMfaRecoveryCodes,
      disableMfa: mocks.disableMfa,
    },
  });
  mocks.enrollMfa.mockResolvedValue(enrollment);
  mocks.verifyMfaEnrollment.mockResolvedValue({ enabled: true });
  mocks.regenerateMfaRecoveryCodes.mockResolvedValue(["cccc-cccc-cccc-cccc"]);
  mocks.disableMfa.mockResolvedValue({ enabled: false });
});

describe("owner MFA settings actions", () => {
  it("re-checks the owner guard before enrollment and returns the one-time secret", async () => {
    const state = await updateMfa(initialState(), form("enroll"));

    expect(mocks.requireOwnerPage).toHaveBeenCalledOnce();
    expect(mocks.enrollMfa).toHaveBeenCalledOnce();
    expect(state.enrollment).toEqual(enrollment);
    expect(state.status).toEqual({ enabled: false, recovery_codes_remaining: 2 });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/app/pengaturan");
  });

  it("requires a current TOTP or recovery code for regeneration", async () => {
    const previous = {
      ...initialState(),
      status: { enabled: true, recovery_codes_remaining: 8 },
    };

    const state = await updateMfa(previous, form("recovery-codes", "AAAA-AAAA-AAAA-AAAA"));

    expect(mocks.regenerateMfaRecoveryCodes).toHaveBeenCalledWith("aaaa-aaaa-aaaa-aaaa");
    expect(state.recoveryCodes).toEqual(["cccc-cccc-cccc-cccc"]);
    expect(state.status).toEqual({ enabled: true, recovery_codes_remaining: 1 });
  });

  it("rejects a malformed disable code without calling the backend", async () => {
    const state = await updateMfa(initialState(), form("disable", "bad"));

    expect(state.error).toContain("kode pemulihan yang valid");
    expect(mocks.disableMfa).not.toHaveBeenCalled();
  });

  it("keeps one-time enrollment codes visible after a wrong verification code", async () => {
    const previous: MfaSettingsState = {
      ...initialState(),
      intent: "enroll",
      status: { enabled: false, recovery_codes_remaining: 2 },
      enrollment,
      completedAt: 1,
    };
    mocks.verifyMfaEnrollment.mockRejectedValue(new ProxyError("invalid code", 401));

    const state = await updateMfa(previous, form("verify", "000000"));

    expect(state.error).toContain("Kode tidak valid");
    expect(state.enrollment).toEqual(enrollment);
    expect(state.completedAt).toBe(1);
  });

  it("clears the session and redirects after successful enrollment verification", async () => {
    const previous: MfaSettingsState = {
      ...initialState(),
      intent: "enroll",
      status: { enabled: false, recovery_codes_remaining: 2 },
      enrollment,
      completedAt: 1,
    };

    await expect(updateMfa(previous, form("verify", "123456"))).rejects.toThrow(
      "REDIRECT:/app/login?notice=mfa_enrolled"
    );

    expect(mocks.clearSession).toHaveBeenCalledOnce();
    expect(mocks.redirect).toHaveBeenCalledWith("/app/login?notice=mfa_enrolled");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("clears a stale Settings enrollment when the backend reports no pending enrollment", async () => {
    const previous: MfaSettingsState = {
      ...initialState(),
      intent: "enroll",
      status: { enabled: false, recovery_codes_remaining: 2 },
      enrollment,
      completedAt: 1,
    };
    mocks.verifyMfaEnrollment.mockRejectedValue(new ProxyError("no pending MFA enrollment", 409));

    const state = await updateMfa(previous, form("verify", "123456"));

    expect(state.enrollment).toBeNull();
    expect(state.status).toEqual({ enabled: false, recovery_codes_remaining: 0 });
    expect(state.error).toContain("Mulai pendaftaran ulang");
  });

  it("treats disable 409 as stale disabled state", async () => {
    const previous = {
      ...initialState(),
      status: { enabled: true, recovery_codes_remaining: 3 },
    };
    mocks.disableMfa.mockRejectedValue(new ProxyError("MFA is not enabled", 409));

    const state = await updateMfa(previous, form("disable", "123456"));

    expect(state.status).toEqual({ enabled: false, recovery_codes_remaining: 0 });
    expect(state.error).toContain("sudah nonaktif");
    expect(state.error).not.toContain("Kode tidak valid");
    expect(mocks.clearSession).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("clears the session and redirects after a successful disable", async () => {
    const previous = {
      ...initialState(),
      status: { enabled: true, recovery_codes_remaining: 3 },
    };

    await expect(updateMfa(previous, form("disable", "123456"))).rejects.toThrow(
      "REDIRECT:/app/login?notice=mfa_disabled"
    );

    expect(mocks.disableMfa).toHaveBeenCalledWith("123456");
    expect(mocks.clearSession).toHaveBeenCalledOnce();
    expect(mocks.redirect).toHaveBeenCalledWith("/app/login?notice=mfa_disabled");
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
