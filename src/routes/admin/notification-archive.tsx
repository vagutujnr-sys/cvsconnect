import { createFileRoute } from "@tanstack/react-router";
import { NotificationArchivePage } from "@/components/admin/pages-b";
import { pageHead } from "@/lib/page-meta";

export const Route = createFileRoute("/admin/notification-archive")({
  head: () => pageHead("Notification Archive", true),
  component: NotificationArchivePage,
});
