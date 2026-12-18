import { createFileRoute } from "@tanstack/react-router";
import { NotificationsPage } from "@/components/member/community-notices";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/app/notifications")({ head: () => pageHead("Notifications"), component: NotificationsPage });
