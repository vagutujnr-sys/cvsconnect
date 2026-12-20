import { jsPDF } from "jspdf";
import type { Payment } from "@/lib/types";

type ReceiptDetails = Pick<
  Payment,
  "reference" | "memberName" | "description" | "amount" | "date" | "method" | "status"
>;

export function createReceiptPdf(payment: ReceiptDetails) {
  if (payment.status !== "Paid") {
    throw new Error("A receipt is available after payment is confirmed.");
  }

  const document = new jsPDF({ format: "a4", unit: "mm" });
  const pageWidth = document.internal.pageSize.getWidth();
  const left = 20;
  const right = pageWidth - left;
  const green: [number, number, number] = [7, 91, 62];
  const gold: [number, number, number] = [242, 194, 26];

  document.setFillColor(...green);
  document.rect(0, 0, pageWidth, 47, "F");
  document.setTextColor(255, 255, 255);
  document.setFont("helvetica", "bold");
  document.setFontSize(17);
  document.text("COUNCIL OF VETERINARY", left, 19);
  document.text("SURGEONS OF ZIMBABWE", left, 27);
  document.setFont("helvetica", "normal");
  document.setFontSize(10);
  document.text("OFFICIAL PAYMENT RECEIPT", left, 37);
  document.setFillColor(...gold);
  document.rect(0, 47, pageWidth, 2, "F");

  document.setTextColor(32, 44, 41);
  document.setFont("helvetica", "bold");
  document.setFontSize(11);
  document.text("RECEIPT NUMBER", left, 64);
  document.setFont("helvetica", "normal");
  document.setFontSize(10);
  document.text(payment.reference, left, 71);

  const amountTop = 82;
  document.setFillColor(243, 248, 245);
  document.roundedRect(left, amountTop, right - left, 30, 3, 3, "F");
  document.setTextColor(72, 86, 80);
  document.setFontSize(9);
  document.text("AMOUNT PAID", left + 6, amountTop + 9);
  document.setTextColor(...green);
  document.setFont("helvetica", "bold");
  document.setFontSize(22);
  document.text(`USD $${payment.amount.toFixed(2)}`, left + 6, amountTop + 22);
  document.setTextColor(...green);
  document.setFontSize(9);
  document.text("PAID", right - 6, amountTop + 17, { align: "right" });

  const rows: Array<[string, string]> = [
    ["Member", payment.memberName],
    ["Description", payment.description],
    ["Payment date", payment.date],
    ["Payment method", payment.method],
    ["Status", payment.status],
  ];
  let y = 128;
  const valueX = left + 58;
  const valueWidth = right - valueX;

  document.setFontSize(10);
  for (const [label, value] of rows) {
    const lines = document.splitTextToSize(value || "—", valueWidth);
    const rowHeight = Math.max(12, lines.length * 5 + 7);
    document.setDrawColor(226, 234, 229);
    document.line(left, y + rowHeight, right, y + rowHeight);
    document.setTextColor(93, 108, 100);
    document.setFont("helvetica", "normal");
    document.text(label, left, y + 7);
    document.setTextColor(32, 44, 41);
    document.setFont("helvetica", "bold");
    document.text(lines, valueX, y + 7);
    y += rowHeight;
  }

  document.setTextColor(93, 108, 100);
  document.setFont("helvetica", "normal");
  document.setFontSize(9);
  document.text("Thank you for your payment.", left, y + 18);
  document.text("Council of Veterinary Surgeons of Zimbabwe", left, y + 24);
  return document;
}

export function downloadReceiptPdf(payment: ReceiptDetails) {
  createReceiptPdf(payment).save(`CVSZ-receipt-${payment.reference}.pdf`);
}
