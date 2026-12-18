import { useEffect } from "react";
import type { ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Home, CreditCard, MapPin, Users, UserRound, Bell, ArrowLeft, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/shared/ui";
import { logoutCurrentMember, useAppState } from "@/lib/app-store";
import { cn } from "@/lib/utils";
const nav = [
  { label: "Home", to: "/app", icon: Home },
  { label: "Payments", to: "/app/payments", icon: CreditCard },
  { label: "Practices", to: "/app/practices", icon: MapPin },
  { label: "Community", to: "/app/community", icon: Users },
  { label: "Profile", to: "/app/profile", icon: UserRound },
] as const;
export function MemberLayout({
  title,
  children,
  home = false,
}: {
  title: string;
  children: ReactNode;
  home?: boolean;
}) {
  const state = useAppState();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const hasMemberSession = state.members.some((member) => member.id === state.currentMemberId);
  const navigate = useNavigate();
  useEffect(() => {
    if (!state.loading && !state.error && !hasMemberSession)
      void navigate({ to: "/", replace: true });
  }, [hasMemberSession, navigate, state.error, state.loading]);
  if (state.loading)
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background text-sm text-muted-foreground">
        Loading account…
      </div>
    );
  if (state.error)
    return (
      <div
        role="alert"
        className="flex min-h-dvh items-center justify-center px-6 text-sm text-destructive"
      >
        {state.error}
      </div>
    );
  if (!hasMemberSession) return null;
  const unread = state.notifications.filter((n) => !n.read).length;
  return (
    <div className="min-h-dvh bg-muted md:flex">
      <aside className="hidden md:flex w-60 shrink-0 flex-col bg-dark-green text-primary-foreground fixed inset-y-0">
        <div className="p-6 flex items-center gap-3 border-b border-sidebar-border">
          <Logo />
          <div>
            <h1 className="font-bold text-xl">CVSZ</h1>
            <p className="text-xs opacity-80">Connect</p>
          </div>
        </div>
        <nav className="p-3 space-y-1 flex-1">
          {nav.map((n) => (
            <Link
              key={n.to}
              to={n.to}
              className={cn(
                "flex items-center gap-3 p-3 rounded-md text-sm",
                path === n.to
                  ? "bg-gold text-accent-foreground font-semibold"
                  : "hover:bg-sidebar-accent",
              )}
            >
              <n.icon size={20} />
              {n.label}
            </Link>
          ))}
          <Link to="/app/subscriptions" className="flex items-center gap-3 p-3 text-sm">
            <CreditCard size={20} />
            Subscriptions
          </Link>
          <Link to="/app/membership-card" className="flex items-center gap-3 p-3 text-sm">
            <UserRound size={20} />
            Membership Card
          </Link>
        </nav>
        <div className="p-4 border-t border-sidebar-border space-y-2">
          <button
            type="button"
            onClick={async () => {
              try {
                await logoutCurrentMember();
                await navigate({ to: "/", replace: true });
              } catch (cause) {
                toast.error(cause instanceof Error ? cause.message : "Unable to log out.");
              }
            }}
            className="flex w-full gap-3 items-center text-sm p-2 text-left"
          >
            <LogOut size={18} />
            Log out
          </button>
          <p className="text-[10px] opacity-60 p-2">
            CVSZ · Professionalism. Integrity. Excellence.
          </p>
        </div>
      </aside>
      <div className="w-full md:ml-60">
        <header className="member-header text-primary-foreground bg-deep-green sticky top-0 z-30">
          <div className="max-w-5xl mx-auto h-[76px] px-5 md:px-8 flex items-center justify-between gap-3">
            {home ? (
              <div className="flex items-center gap-3">
                <Logo className="w-12 h-14" />
                <div>
                  <span className="text-xl font-bold">CVSZ</span>
                  <p className="text-xs font-medium">Connect</p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Button variant="ghost" size="icon" asChild title="Back to home">
                  <Link to="/app">
                    <ArrowLeft />
                  </Link>
                </Button>
                <h1 className="text-lg font-semibold">{title}</h1>
              </div>
            )}
            <Button variant="ghost" size="icon" asChild className="relative" title="Notifications">
              <Link to="/app/notifications">
                <Bell size={21} />
                {unread > 0 && (
                  <span className="absolute top-0 right-0 w-4 h-4 rounded-full bg-gold text-accent-foreground text-[10px] flex items-center justify-center font-bold">
                    {unread}
                  </span>
                )}
              </Link>
            </Button>
          </div>
        </header>
        <main className="max-w-5xl mx-auto px-2 sm:px-4 md:px-8 py-5 pb-24 md:pb-10">
          {children}
        </main>
        <nav className="md:hidden fixed bottom-0 inset-x-0 bg-gold border-t border-gold z-40 grid grid-cols-5 pt-2 pb-[max(10px,env(safe-area-inset-bottom))]">
          {nav.map((n) => {
            const selected = path === n.to;
            return (
              <Link
                key={n.to}
                to={n.to}
                activeOptions={{ exact: true }}
                aria-label={n.label}
                aria-current={selected ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center gap-1 py-1 text-[10px]",
                  selected ? "justify-center" : "justify-start",
                )}
              >
                <span
                  className={cn(
                    "flex items-center justify-center rounded-full",
                    selected
                      ? "h-12 w-12 bg-dark-green text-primary-foreground"
                      : "h-10 w-10 text-accent-foreground/80",
                  )}
                >
                  <n.icon size={selected ? 23 : 21} strokeWidth={selected ? 2.5 : 1.8} />
                </span>
                {!selected && <span>{n.label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
