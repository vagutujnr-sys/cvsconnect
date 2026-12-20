import { describe, expect, it } from "vitest";
import {
  hasPaymentProfile,
  isEcoCashPhoneNumber,
  isVisibleInMemberPaymentHistory,
  isSavedPaymentEmail,
  PAYNOW_TEST_SCENARIOS,
} from "@/lib/member-payment";

describe("annual subscription payment profile requirements", () => {
  it("requires both a full name and a National ID number", () => {
    expect(hasPaymentProfile("Dr. Example", "12345678")).toBe(true);
    expect(hasPaymentProfile("Dr. Example", "")).toBe(false);
    expect(hasPaymentProfile("", "12345678")).toBe(false);
    expect(hasPaymentProfile("  ", "  ")).toBe(false);
  });

  it("hides unpaid payment attempts after 24 hours but keeps paid history", () => {
    const now = Date.parse("2026-12-20T12:00:00.000Z");
    const recent = "2026-12-20T11:59:59.000Z";
    const old = "2026-12-19T11:59:59.000Z";

    expect(isVisibleInMemberPaymentHistory("Pending", recent, now)).toBe(true);
    expect(isVisibleInMemberPaymentHistory("Pending", old, now)).toBe(false);
    expect(isVisibleInMemberPaymentHistory("Failed", old, now)).toBe(false);
    expect(isVisibleInMemberPaymentHistory("Paid", old, now)).toBe(true);
    expect(isVisibleInMemberPaymentHistory("Refunded", old, now)).toBe(true);
  });

  describe("EcoCash payment contact requirements", () => {
    it("accepts Zimbabwe Econet numbers in local and international formats", () => {
      expect(isEcoCashPhoneNumber("0771234567")).toBe(true);
      expect(isEcoCashPhoneNumber("+263 78 123 4567")).toBe(true);
      expect(isEcoCashPhoneNumber("0711234567")).toBe(false);
    });

    it("requires a real saved contact email, not the synthetic login address", () => {
      expect(isSavedPaymentEmail("vet@example.com")).toBe(true);
      expect(isSavedPaymentEmail("263771234567@cvsz.member.invalid")).toBe(false);
      expect(isSavedPaymentEmail("")).toBe(false);
    });

    it("uses only Paynow's documented EcoCash test numbers", () => {
      expect(Object.values(PAYNOW_TEST_SCENARIOS).map(({ phone }) => phone)).toEqual([
        "0771111111",
        "0772222222",
        "0773333333",
        "0774444444",
      ]);
    });
  });
});
