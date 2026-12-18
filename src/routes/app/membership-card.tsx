import { createFileRoute } from "@tanstack/react-router";
import { CardPage } from "@/components/member/practice-profile";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/app/membership-card")({ head: () => pageHead("Membership Card"), component: CardPage });
