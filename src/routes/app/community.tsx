import { createFileRoute } from "@tanstack/react-router";
import { CommunityPage } from "@/components/member/community-notices";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/app/community")({ head: () => pageHead("Community"), component: CommunityPage });
