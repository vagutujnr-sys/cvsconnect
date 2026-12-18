import { describe, expect, it } from "vitest";
import { getIntegrationStatus } from "@/lib/integrations.server";

describe("integration configuration status", () => {
  it("reports missing integration variables without returning their values", () => {
    const status = getIntegrationStatus({
      PAYNOW_INTEGRATION_ID: "integration-id",
      SMSPOP_API_TOKEN: "private-token",
    });

    expect(status.paynow.configured).toBe(false);
    expect(status.paynow.missing).toContain("PAYNOW_INTEGRATION_KEY");
    expect(status.paynow.missing).toContain("APP_BASE_URL or PAYNOW_RETURN_URL");
    expect(status.sms.configured).toBe(false);
    expect(status.sms.missing).toContain("SMSPOP_SENDER_ID");
    expect(status.email.configured).toBe(false);
    expect(status.email.missing).toContain("EMAILER_API_TOKEN");
    expect(JSON.stringify(status)).not.toContain("private-token");
  });

  it("marks both providers configured when their server settings are present", () => {
    const status = getIntegrationStatus({
      PAYNOW_INTEGRATION_ID: "integration-id",
      PAYNOW_INTEGRATION_KEY: "private-paynow-key",
      APP_BASE_URL: "https://example.test",
      SMSPOP_API_TOKEN: "private-token",
      SMSPOP_SENDER_ID: "CVSZ",
      EMAILER_API_TOKEN: "private-emailer-token",
    });

    expect(status).toEqual({
      paynow: { configured: true, missing: [] },
      sms: { configured: true, missing: [] },
      email: { configured: true, missing: [] },
    });
    expect(JSON.stringify(status)).not.toContain("private-paynow-key");
    expect(JSON.stringify(status)).not.toContain("private-emailer-token");
  });
});
