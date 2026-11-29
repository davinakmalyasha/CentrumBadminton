import { beforeEach, describe, expect, it, vi } from "vitest";
import { signIn, type SignInState } from "@/app/app/login/actions";

const mocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  verifyLoginMfa: vi.fn(),
  enrollMfaWithToken: vi.fn(),
  verifyMfaEnrollmentWithToken: vi.fn(),
  rateLimitDistributed: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.10" }),
}));

vi.mock("@/lib/ratelimit", () => ({
  clientIp: () => "203.0.113.10",
  rateLimitDistributed: mocks.rateLimitDistributed,
}));

vi.mock("@/lib/proxy/client", () => ({
  createClient: async () => ({
    auth: {
      signInWithPassword: mocks.signInWithPassword,
      verifyLoginMfa: mocks.verifyLoginMfa,
      enrollMfaWithToken: mocks.enrollMfaWithToken,
      verifyMfaEnrollmentWithToken: mocks.verifyMfaEnrollmentWithToken,
    },
  }),
}));

const credentials: SignInState = {
  step: "credentials",
  email: "",
  mfaToken: null,
  enrollmentToken: null,
  enrollment: null,
  expiresIn: null,
  error: null,
  message: null,
};

const bootstrapEnrollment = {
  secret: "ABCDEF",
  otpauth_uri: "otpauth://totp/AgentsProxy:owner@example.com?secret=ABCDEF",
  recovery_codes: ["aaaa-aaaa-aaaa-aaaa"],
  enrollmentToken: "verify-token-123",
};

function challengeState(): SignInState {
  return {
    step: "mfa",
    email: "owner@example.com",
    mfaToken: "challenge-123",
    enrollmentToken: null,
    enrollment: null,
    expiresIn: 300,
    error: null,
    message: null,
  };
}

function enrollmentState(): SignInState {
  return {
    step: "enroll",
    email: "owner@example.com",
    mfaToken: null,
    enrollmentToken: "verify-token-123",
    enrollment: bootstrapEnrollment,
    expiresIn: 300,
    error: null,
    message: null,
  };
}

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rateLimitDistributed.mockResolvedValue({ ok: true, retryAfterSec: 0 });
  mocks.signInWithPassword.mockResolvedValue({
    data: { token: "session-token-123", user: { id: "u1", email: "owner@example.com" } },
    error: null,
  });
  mocks.verifyLoginMfa.mockResolvedValue({
    data: { token: "session-token-123", user: { id: "u1", email: "owner@example.com" } },
    error: null,
  });
  mocks.enrollMfaWithToken.mockResolvedValue({ data: bootstrapEnrollment, error: null });
  mocks.verifyMfaEnrollmentWithToken.mockResolvedValue({
    data: { enabled: true },
    error: null,
  });
});

describe("two-step staff login", () => {
  it("moves to the MFA step without treating the password response as a session", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { mfaRequired: true, mfaToken: "challenge-123", expires_in: 300 },
      error: null,
    });

    const state = await signIn(
      credentials,
      form({ email: "Owner@Example.com", password: "secret" })
    );

    expect(state).toEqual({
      step: "mfa",
      email: "owner@example.com",
      mfaToken: "challenge-123",
      enrollmentToken: null,
      enrollment: null,
      expiresIn: 300,
      error: null,
      message: null,
    });
    expect(mocks.verifyLoginMfa).not.toHaveBeenCalled();
  });

  it("returns to password entry after a wrong code because the challenge was consumed", async () => {
    mocks.verifyLoginMfa.mockResolvedValue({
      data: null,
      error: { status: 401, message: "invalid code" },
    });

    const state = await signIn(
      challengeState(),
      form({
        email: "owner@example.com",
        mfaToken: "challenge-123",
        expires_in: "300",
        code: "000000",
      })
    );

    expect(state.step).toBe("credentials");
    expect(state.mfaToken).toBeNull();
    expect(state.error).toContain("tantangan baru");
    expect(mocks.verifyLoginMfa).toHaveBeenCalledWith("challenge-123", "000000");
  });

  it("keeps an unused challenge for a client-side code format correction", async () => {
    const state = await signIn(
      challengeState(),
      form({
        email: "owner@example.com",
        mfaToken: "challenge-123",
        expires_in: "300",
        code: "bad",
      })
    );

    expect(state.step).toBe("mfa");
    expect(state.mfaToken).toBe("challenge-123");
    expect(mocks.verifyLoginMfa).not.toHaveBeenCalled();
  });

  it("also drops the challenge after a network failure because consumption is uncertain", async () => {
    mocks.verifyLoginMfa.mockResolvedValue({
      data: null,
      error: { status: 0, message: "offline" },
    });

    const state = await signIn(
      challengeState(),
      form({
        email: "owner@example.com",
        mfaToken: "challenge-123",
        expires_in: "300",
        code: "123456",
      })
    );

    expect(state.step).toBe("credentials");
    expect(state.mfaToken).toBeNull();
  });

  it("normalises uppercase recovery codes before exchange", async () => {
    await expect(
      signIn(
        challengeState(),
        form({
          email: "owner@example.com",
          mfaToken: "challenge-123",
          expires_in: "300",
          code: "AAAA-AAAA-AAAA-AAAA",
        })
      )
    ).rejects.toThrow("REDIRECT:/app");

    expect(mocks.verifyLoginMfa).toHaveBeenCalledWith("challenge-123", "aaaa-aaaa-aaaa-aaaa");
  });

  it("redirects to the app after a successful MFA exchange", async () => {
    await expect(
      signIn(
        challengeState(),
        form({
          email: "owner@example.com",
          mfaToken: "challenge-123",
          expires_in: "300",
          code: "123456",
        })
      )
    ).rejects.toThrow("REDIRECT:/app");
  });
});

describe("secure MFA bootstrap enrollment", () => {
  it("starts enrollment with the bootstrap capability instead of asking for a TOTP", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { mfaEnrollmentRequired: true, enrollmentToken: "start-token-123", expires_in: 300 },
      error: null,
    });

    const state = await signIn(
      credentials,
      form({ email: "owner@example.com", password: "secret" })
    );

    expect(mocks.enrollMfaWithToken).toHaveBeenCalledWith("start-token-123");
    expect(state).toEqual(enrollmentState());
    expect(state.mfaToken).toBeNull();
  });

  it("returns to password login if the bootstrap capability is expired or consumed", async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { mfaEnrollmentRequired: true, enrollmentToken: "expired-token" },
      error: null,
    });
    mocks.enrollMfaWithToken.mockResolvedValue({
      data: null,
      error: { status: 401, message: "invalid capability" },
    });

    const state = await signIn(
      credentials,
      form({ email: "owner@example.com", password: "secret" })
    );

    expect(state.step).toBe("credentials");
    expect(state.enrollment).toBeNull();
    expect(state.error).toContain("kedaluwarsa");
  });

  it("burns the bootstrap flow back to password login after a wrong verification code", async () => {
    mocks.verifyMfaEnrollmentWithToken.mockResolvedValue({
      data: null,
      error: { status: 401, message: "invalid code" },
    });

    const state = await signIn(
      enrollmentState(),
      form({
        email: "owner@example.com",
        enrollmentToken: "verify-token-123",
        expires_in: "300",
        code: "000000",
      })
    );

    expect(state.step).toBe("credentials");
    expect(state.enrollmentToken).toBeNull();
    expect(state.enrollment).toBeNull();
    expect(mocks.verifyMfaEnrollmentWithToken).toHaveBeenCalledWith("verify-token-123", "000000");
  });

  it("keeps the enrollment panel for a client-side code format correction", async () => {
    const state = await signIn(
      enrollmentState(),
      form({
        email: "owner@example.com",
        enrollmentToken: "verify-token-123",
        expires_in: "300",
        code: "bad",
      })
    );

    expect(state.step).toBe("enroll");
    expect(state.enrollment).toEqual(bootstrapEnrollment);
    expect(mocks.verifyMfaEnrollmentWithToken).not.toHaveBeenCalled();
  });

  it("asks for a fresh password/MFA login after bootstrap verification succeeds", async () => {
    const state = await signIn(
      enrollmentState(),
      form({
        email: "owner@example.com",
        enrollmentToken: "verify-token-123",
        expires_in: "300",
        code: "123456",
      })
    );

    expect(state.step).toBe("credentials");
    expect(state.error).toBeNull();
    expect(state.message).toContain("MFA aktif");
  });
});
