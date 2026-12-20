import { describe, expect, it } from "vitest";
import { createReceiptPdf } from "@/lib/receipt";
import type { Payment } from "@/lib/types";

const payment = {
  reference: "CASH-123456789ABC",
  memberName: "Dr Jane Doe",
  description: "Annual subscription 2026 - 2027",
  amount: 120,
  date: "20 December 2026",
  method: "Cash",
  status: "Paid",
} satisfies Pick<
  Payment,
  "reference" | "memberName" | "description" | "amount" | "date" | "method" | "status"
>;

describe("payment receipt PDF", () => {
  it("generates a downloadable PDF for a confirmed payment", () => {
    const output = createReceiptPdf(payment).output("arraybuffer");

    expect(new TextDecoder().decode(output.slice(0, 5))).toBe("%PDF-");
  });

  it("does not generate receipts for unconfirmed payments", () => {
    expect(() => createReceiptPdf({ ...payment, status: "Pending" })).toThrow(
      "A receipt is available after payment is confirmed.",
    );
  });
});
