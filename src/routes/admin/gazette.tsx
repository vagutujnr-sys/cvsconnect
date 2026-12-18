import { createFileRoute } from "@tanstack/react-router";
import { GazettePage } from "@/components/admin/pages-b";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/admin/gazette")({ head: () => pageHead("Gazette", true), component: GazettePage });
