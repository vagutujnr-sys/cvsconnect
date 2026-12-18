import { createFileRoute } from "@tanstack/react-router";
import { PracticesAdminPage } from "@/components/admin/pages-a";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/admin/practices")({
  validateSearch: (s: Record<string, unknown>): { q?: string; status?: string } => ({ ...(typeof s["q"] === "string" && s["q"] ? { q: s["q"] } : {}), ...(typeof s["status"] === "string" && s["status"] !== "All" ? { status: s["status"] } : {}) }),
  head: () => pageHead("Practices", true),
  component: Page,
});
function Page() {
  const { q = "", status = "All" } = Route.useSearch();
  const nav = Route.useNavigate();
  return <PracticesAdminPage q={q} status={status} set={(k, v) => void nav({ search: (p) => { const { [k]: _old, ...rest } = p; return v && v !== "All" ? { ...rest, [k]: v } : rest; }, replace: k === "q" })} />;
}
