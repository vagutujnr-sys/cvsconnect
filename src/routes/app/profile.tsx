import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/components/member/practice-profile";
import { pageHead } from "@/lib/page-meta";
export const Route = createFileRoute("/app/profile")({ head: () => pageHead("My Profile"), component: ProfilePage });
