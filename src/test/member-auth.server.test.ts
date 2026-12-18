import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const adminMocks = vi.hoisted(() => ({
  createUser: vi.fn(),
  listUsers: vi.fn(),
  updateUserById: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { admin: adminMocks }, rpc: adminMocks.rpc }),
}));

import { createMemberAuthUser } from "@/lib/member-auth.server";

describe("server-side member account creation", () => {
  beforeEach(() => {
    vi.stubEnv("SUPABASE_URL", "https://supabase.example");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "server-only-test-key");
    adminMocks.createUser.mockReset();
    adminMocks.listUsers.mockReset();
    adminMocks.updateUserById.mockReset();
    adminMocks.rpc.mockReset().mockResolvedValue({ data: true, error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("creates the synthetic login user as email-confirmed without sending mail", async () => {
    adminMocks.createUser.mockResolvedValue({ error: null });

    await createMemberAuthUser(
      "+263 77 123 4567",
      "123456",
      "123e4567-e89b-12d3-a456-426614174000",
      "Test Member",
      "vet@example.com",
    );

    expect(adminMocks.rpc).toHaveBeenCalledWith("claim_member_email_otp", {
      p_challenge_id: "123e4567-e89b-12d3-a456-426614174000",
      p_phone_digits: "263771234567",
      p_email: "vet@example.com",
    });
    expect(adminMocks.createUser).toHaveBeenCalledWith({
      email: "263771234567@cvsz.member.invalid",
      password: "123456",
      email_confirm: true,
      user_metadata: { full_name: "Test Member" },
    });
  });

  it("confirms and recovers an existing synthetic user after a failed signup", async () => {
    adminMocks.createUser.mockResolvedValue({
      error: { code: "email_exists", message: "User already registered" },
    });
    adminMocks.listUsers.mockResolvedValue({
      data: { users: [{ id: "member-auth-id", email: "263771234567@cvsz.member.invalid" }] },
      error: null,
    });
    adminMocks.updateUserById.mockResolvedValue({ error: null });

    await createMemberAuthUser(
      "+263 77 123 4567",
      "123456",
      "123e4567-e89b-12d3-a456-426614174000",
    );

    expect(adminMocks.updateUserById).toHaveBeenCalledWith("member-auth-id", {
      password: "123456",
      email_confirm: true,
    });
  });
});
