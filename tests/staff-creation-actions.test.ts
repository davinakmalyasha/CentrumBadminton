import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStaff } from "@/app/app/(protected)/actions";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  proxyRegister: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`REDIRECT:${path}`);
  },
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/ratelimit", () => ({ rateLimitDistributed: vi.fn() }));
vi.mock("@/lib/proxy/client", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/proxy/register", () => ({ proxyRegister: mocks.proxyRegister }));

function form(code?: string, password = "secret123"): FormData {
  const data = new FormData();
  data.set("full_name", "New Staff");
  data.set("phone", "081234567890");
  data.set("email", "staff@example.com");
  data.set("password", password);
  if (code !== undefined) data.set("code", code);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createClient.mockResolvedValue({
    auth: {
      getUser: async () => ({
        data: { user: { id: "owner-1", email: "owner@example.com", role: "owner" } },
      }),
    },
    rpc: async () => ({ data: true, error: null }),
  });
  mocks.proxyRegister.mockResolvedValue({ data: { id: "staff-1" }, error: null });
});

describe("staff creation MFA step-up", () => {
  it("asks for re-login when the owner session is already missing", async () => {
    mocks.createClient.mockResolvedValue({
      auth: { getUser: async () => ({ data: { user: null } }) },
      rpc: async () => ({ data: false, error: null }),
    });

    const state = await createStaff({ error: null }, form("123456"));

    expect(state.mfaRequired).toBeUndefined();
    expect(state.error).toContain("Sesi owner tidak ditemukan");
    expect(mocks.proxyRegister).not.toHaveBeenCalled();
  });

  it("omits code when the owner does not provide one", async () => {
    const state = await createStaff({ error: null }, form());

    expect(state.error).toBeNull();
    expect(mocks.proxyRegister).toHaveBeenCalledWith({
      email: "staff@example.com",
      password: "secret123",
      full_name: "New Staff",
      phone: "081234567890",
    });
  });

  it("normalises and forwards a current TOTP or recovery code", async () => {
    await createStaff({ error: null }, form("AAAA-AAAA-AAAA-AAAA"));

    expect(mocks.proxyRegister).toHaveBeenCalledWith(
      expect.objectContaining({ code: "aaaa-aaaa-aaaa-aaaa" })
    );
  });

  it("prompts for MFA without discarding staff data when step-up is required", async () => {
    mocks.proxyRegister.mockResolvedValue({
      data: null,
      error: { status: 401, message: "MFA step-up required" },
    });

    const state = await createStaff({ error: null }, form());

    expect(state.mfaRequired).toBe(true);
    expect(state.error).toContain("MFA owner wajib diverifikasi");
  });

  it("keeps the MFA prompt active after an invalid code", async () => {
    mocks.proxyRegister.mockResolvedValue({
      data: null,
      error: { status: 401, message: "invalid MFA code" },
    });

    const state = await createStaff({ error: null }, form("000000"));

    expect(state.mfaRequired).toBe(true);
    expect(state.error).toContain("Kode MFA tidak valid");
  });

  it("distinguishes a stale session from an MFA code failure", async () => {
    mocks.proxyRegister.mockResolvedValue({
      data: null,
      error: { status: 401, message: "recent authentication required" },
    });

    const state = await createStaff({ error: null }, form("123456"));

    expect(state.mfaRequired).toBeUndefined();
    expect(state.error).toContain("15 menit");
  });

  it.each(["owner session required", "invalid or expired session"])(
    "asks for re-login without showing an MFA prompt for: %s",
    async (message) => {
      mocks.proxyRegister.mockResolvedValue({ data: null, error: { status: 401, message } });

      const state = await createStaff({ error: null }, form("123456"));

      expect(state.mfaRequired).toBeUndefined();
      expect(state.error).toContain("Masuk kembali");
    }
  );

  it("does not label an unknown 401 as an MFA failure", async () => {
    mocks.proxyRegister.mockResolvedValue({ data: null, error: { status: 401, message: "denied" } });

    const state = await createStaff({ error: null }, form("123456"));

    expect(state.mfaRequired).toBeUndefined();
    expect(state.error).toContain("ditolak");
  });

  it("clears the MFA code after a duplicate email response", async () => {
    mocks.proxyRegister.mockResolvedValue({
      data: null,
      error: { status: 409, message: "email already registered" },
    });

    const state = await createStaff({ error: null }, form("123456"));

    expect(state.clearMfaCode).toBe(true);
    expect(state.error).toContain("Email sudah terdaftar");
  });

  it("accepts a password at exactly 72 UTF-8 bytes", async () => {
    const state = await createStaff({ error: null }, form(undefined, "😀".repeat(18)));

    expect(state.error).toBeNull();
    expect(mocks.proxyRegister).toHaveBeenCalledWith(
      expect.objectContaining({ password: "😀".repeat(18) })
    );
  });

  it("rejects a password above 72 UTF-8 bytes", async () => {
    const state = await createStaff({ error: null }, form(undefined, "😀".repeat(19)));

    expect(state.error).toContain("72 byte UTF-8");
    expect(mocks.proxyRegister).not.toHaveBeenCalled();
  });

  it("rejects a malformed code before calling the backend", async () => {
    const state = await createStaff({ error: null }, form("bad"));

    expect(state.mfaRequired).toBe(true);
    expect(mocks.proxyRegister).not.toHaveBeenCalled();
  });
});
