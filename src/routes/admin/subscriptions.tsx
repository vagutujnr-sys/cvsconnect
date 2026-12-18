import { createFileRoute } from "@tanstack/react-router";
import { SubscriptionsPage } from "@/components/admin/pages-a";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/admin/subscriptions")({ head: () => pageHead("Subscriptions", true), component: SubscriptionsPage });
