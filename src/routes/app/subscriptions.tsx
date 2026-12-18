import { createFileRoute } from "@tanstack/react-router";
import { SubscriptionPage } from "@/components/member/home-finance";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/app/subscriptions")({ head: () => pageHead("Subscriptions"), component: SubscriptionPage });
