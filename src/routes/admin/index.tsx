import { createFileRoute } from "@tanstack/react-router";
import { DashboardPage } from "@/components/admin/pages-a";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/admin/")({ head: () => pageHead("Dashboard", true), component: DashboardPage });
