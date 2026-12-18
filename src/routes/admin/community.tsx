import { createFileRoute } from "@tanstack/react-router";
import { CommunityAdminPage } from "@/components/admin/pages-b";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/admin/community")({ head: () => pageHead("Community", true), component: CommunityAdminPage });
