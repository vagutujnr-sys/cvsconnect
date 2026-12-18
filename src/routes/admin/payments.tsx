import { createFileRoute } from "@tanstack/react-router";
import { PaymentsAdminPage } from "@/components/admin/pages-a";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/admin/payments")({
  validateSearch: (s: Record<string, unknown>): { q?: string; status?: string } => ({ ...(typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}), ...(typeof s["status"] === "string" && s["status"] !== "All" ? { status: s["status"] } : {}) }),
  head: () => pageHead("Payments", true),
  component: Page,
});
function Page() {
  const { q = "", status = "All" } = Route.useSearch();
  const nav = Route.useNavigate();
  return <PaymentsAdminPage q={q} status={status} set={(k, v) => void nav({ search: (p) => { const { [k]: _old, ...rest } = p; return v && v !== "All" ? { ...rest, [k]: v } : rest; }, replace: k === "q" })} />;
}
