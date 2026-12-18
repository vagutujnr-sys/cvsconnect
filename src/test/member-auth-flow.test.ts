import { beforeEach, describe, expect, it, vi } from "vitest";

const { signInWithPassword } = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
}));

vi.mock("@/lib/supabase", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/supabase")>();
  return {
    ...original,
    getSupabaseClient: () => ({ auth: { signInWithPassword } }),
  };
});

import { signInMember } from "@/lib/member-auth";

describe("member sign-in email aliases", () => {
  beforeEach(() => {
    signInWithPassword.mockReset();
  });

  it("tries the new phone-based email before the legacy alias", async () => {
    signInWithPassword
      .mockResolvedValueOnce({ error: { message: "Invalid login credentials" } })
      .mockResolvedValueOnce({ error: null });

    await expect(signInMember("+263 77 123 4567", "123456")).resolves.toBeUndefined();
    expect(signInWithPassword).toHaveBeenNthCalledWith(1, {
      email: "263771234567@cvsz.member.invalid",
      password: "123456",
    });
    expect(signInWithPassword).toHaveBeenNthCalledWith(2, {
      email: "member-263771234567@accounts.cvsz.invalid",
      password: "123456",
    });
  });

  it("does not try the legacy alias when the new alias succeeds", async () => {
    signInWithPassword.mockResolvedValueOnce({ error: null });

    await expect(signInMember("+263 77 123 4567", "123456")).resolves.toBeUndefined();
    expect(signInWithPassword).toHaveBeenCalledTimes(1);
  });
});
