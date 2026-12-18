import { format, formatDistanceToNowStrict } from "date-fns";

export const money = (amount: number) => `$${amount.toFixed(2)}`;
function validDate(iso: string) {
  const date = new Date(iso);
  return iso && !Number.isNaN(date.getTime()) ? date : null;
}

export const fmtDate = (iso: string) => {
  const date = validDate(iso);
  return date ? format(date, "dd MMM yyyy") : "—";
};
export const fmtLong = (iso: string) => {
  const date = validDate(iso);
  return date ? format(date, "dd MMMM yyyy") : "—";
};
export function timeAgo(iso: string) {
  const date = validDate(iso);
  if (!date) return "—";
  const distance = formatDistanceToNowStrict(date);
  return (
    distance
      .replace(/ seconds?/, "s")
      .replace(/ minutes?/, "m")
      .replace(/ hours?/, "h")
      .replace(/ days?/, "d")
      .replace(/ months?/, "mo")
      .replace(/ years?/, "y") + " ago"
  );
}
export const initials = (name: string) =>
  name
    .replace(/^Dr\.? /, "")
    .split(/\s+/)
    .map((word) => word[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

export function downloadFile(name: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function toCsv(rows: Record<string, string | number>[]) {
  if (!rows.length) return "";
  const headers = Object.keys(rows[0] ?? {});
  const escape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => escape(row[header] ?? "")).join(",")),
  ].join("\n");
}

export function receiptHtml(payment: {
  reference: string;
  memberName: string;
  description: string;
  amount: number;
  date: string;
  method: string;
  status: string;
}) {
  if (payment.status !== "Paid")
    throw new Error("A receipt is available after payment is confirmed.");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${payment.reference}</title>
<style>body{font-family:Inter,Arial,sans-serif;color:#202C29;max-width:640px;margin:40px auto;padding:24px;border:1px solid #E6ECE8}
h1{color:#075B3E;margin:0}small{color:#74817B}table{width:100%;border-collapse:collapse;margin-top:24px}td{padding:10px;border-bottom:1px solid #E6ECE8}
.t{font-size:22px;font-weight:700;color:#075B3E}.bar{height:6px;background:#F2C21A;margin:16px 0}</style></head><body>
<h1>Council of Veterinary Surgeons of Zimbabwe</h1><small>Payment Receipt</small><div class="bar"></div>
<table><tr><td>Receipt No.</td><td>${payment.reference}</td></tr><tr><td>Member</td><td>${payment.memberName}</td></tr>
<tr><td>Description</td><td>${payment.description}</td></tr><tr><td>Payment date</td><td>${payment.date}</td></tr>
<tr><td>Method</td><td>${payment.method}</td></tr><tr><td>Status</td><td>${payment.status}</td></tr>
<tr><td>Amount</td><td class="t">$${payment.amount.toFixed(2)}</td></tr></table></body></html>`;
}
