import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/admin/pages-b";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/admin/settings")({ head: () => pageHead("Settings", true), component: SettingsPage });
