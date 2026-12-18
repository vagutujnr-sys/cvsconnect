import { createFileRoute } from "@tanstack/react-router";
import { AdminLoginPage } from "@/components/admin/login";
import { pageHead } from "@/lib/page-meta";

export const Route = createFileRoute("/admin/login")({
  head: () => pageHead("Admin Login", true),
  component: AdminLoginPage,
});
