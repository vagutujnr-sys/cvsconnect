import { describe, expect, it } from "vitest";
import { fmtDate, fmtLong, timeAgo } from "@/lib/format";
import { legacyMemberLoginEmail, memberLoginEmail } from "@/lib/supabase";

describe("phone-derived member login addresses", () => {
  it("normalizes the phone to digits before deriving a synthetic email", () => {
    expect(memberLoginEmail("+263 77 123 4567")).toBe("263771234567@cvsz.member.invalid");
  });

  it("can still identify the legacy email alias for existing accounts", () => {
    expect(legacyMemberLoginEmail("+263 77 123 4567")).toBe(
      "member-263771234567@accounts.cvsz.invalid",
    );
  });

  it("rejects phone numbers that are too short to identify a login", () => {
    expect(() => memberLoginEmail("123456")).toThrow("Enter a valid mobile number.");
  });
});

describe("date formatting", () => {
  it("uses a placeholder for missing or invalid dates", () => {
    expect(fmtDate("")).toBe("—");
    expect(fmtLong("not-a-date")).toBe("—");
    expect(timeAgo("not-a-date")).toBe("—");
  });
});
