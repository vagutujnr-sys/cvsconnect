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
