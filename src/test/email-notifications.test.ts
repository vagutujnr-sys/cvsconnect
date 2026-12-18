import { describe, expect, it } from "vitest";
import { shouldSendSmsWithEmail } from "@/lib/email";

describe("email campaign SMS policy", () => {
  it("limits paired SMS to payment and welcome notifications", () => {
    expect(shouldSendSmsWithEmail("Payment Notifications")).toBe(true);
    expect(shouldSendSmsWithEmail("Welcome Messages")).toBe(true);
    expect(shouldSendSmsWithEmail("Subscription Reminders")).toBe(false);
    expect(shouldSendSmsWithEmail("Practice Updates")).toBe(false);
    expect(shouldSendSmsWithEmail("Community Announcements")).toBe(false);
  });
});
