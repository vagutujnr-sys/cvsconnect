import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/components/member/home-finance";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/app/")({ head: () => pageHead("Home"), component: HomePage });
