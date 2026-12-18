import { createFileRoute } from "@tanstack/react-router";
import { NotificationsAdminPage } from "@/components/admin/pages-b";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/admin/notifications")({ head: () => pageHead("Notifications", true), component: NotificationsAdminPage });
