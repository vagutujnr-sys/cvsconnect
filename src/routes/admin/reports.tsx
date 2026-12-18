import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/admin/pages-b";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/admin/reports")({ head: () => pageHead("Reports", true), component: ReportsPage });
