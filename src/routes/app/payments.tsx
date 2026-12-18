import { createFileRoute } from "@tanstack/react-router";
import { PaymentsPage } from "@/components/member/home-finance";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/app/payments")({
  validateSearch: (s: Record<string, unknown>): { q?: string; status?: string } => ({ ...(typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}), ...(typeof s["status"] === "string" && s["status"] !== "All" ? { status: s["status"] } : {}) }),
  head: () => pageHead("Payments"),
  component: Page,
});
function Page() {
  const { q = "", status = "All" } = Route.useSearch();
  const nav = Route.useNavigate();
  return <PaymentsPage query={q} filter={status} setQuery={(v) => void nav({ search: ({ q: _q, ...p }) => (v ? { ...p, q: v } : p), replace: true })} setFilter={(v) => void nav({ search: ({ status: _s, ...p }) => (v === "All" ? p : { ...p, status: v }) })} />;
}
