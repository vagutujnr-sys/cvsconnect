import { isValidElement, type ReactNode } from "react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Home,
  Users,
  CreditCard,
  Wallet,
  Building2,
  FileText,
  Bell,
  MessagesSquare,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  CalendarDays,
  Smartphone,
  Search,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo, Avatar } from "@/components/shared/ui";
import { logoutCurrentMember, useAppState } from "@/lib/app-store";
import { cn } from "@/lib/utils";

const nav = [
  ["Dashboard", "/admin", Home],
  ["Members", "/admin/members", Users],
  ["Subscriptions", "/admin/subscriptions", CreditCard],
  ["Payments", "/admin/payments", Wallet],
  ["Practices", "/admin/practices", Building2],
  ["Gazette", "/admin/gazette", FileText],
  ["Notifications", "/admin/notifications", Bell],
  ["Community", "/admin/community", MessagesSquare],
  ["Reports", "/admin/reports", BarChart3],
  ["Settings", "/admin/settings", Settings],
] as const;

export function AdminLayout({
  title,
  subtitle,
  icon: Icon,
  actions,
  children,
}: {
  title: string;
  subtitle: string;
  icon: typeof Home;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const path = useRouterState({ select: (router) => router.location.pathname });
  const [open, setOpen] = useState(false);
  const state = useAppState();
  const navigate = useNavigate();
  const isStaff = Boolean(state.role && state.role !== "member");

  useEffect(() => {
    if (!state.loading && !state.error && !isStaff) {
      void navigate({ to: "/admin/login", replace: true });
    }
  }, [isStaff, navigate, state.currentMemberId, state.error, state.loading]);

  if (state.loading || !isStaff) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background px-6 text-sm text-muted-foreground">
        {state.error ? state.error : state.loading ? "Loading account…" : "Redirecting…"}
      </div>
    );
  }

  const pending =
    state.payments.filter((payment) => payment.status === "Pending").length +
    state.practices.filter((practice) => practice.status === "Pending Review").length;
  const displayName =
    state.members.find((member) => member.id === state.currentMemberId)?.name ?? "Council Staff";
  const today = new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date());

  return (
    <div className="min-h-dvh bg-background">
      <aside
        className={cn(
          "bg-deep-green text-primary-foreground w-56 flex flex-col fixed inset-y-0 left-0 z-50 transition-transform lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="p-4 text-center border-b border-sidebar-border">
          <Logo className="h-16 w-16 mx-auto" />
          <p className="font-bold text-xl mt-1">CVSZ</p>
          <p className="text-xs leading-tight opacity-90">
            Council of Veterinary
            <br />
            Surgeons of Zimbabwe
          </p>
        </div>
        <nav className="py-3 flex-1 overflow-y-auto">
          {nav.map(([label, to, NavIcon]) => {
            const active =
              to === "/admin" ? path === to || path === "/admin/" : path.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-5 py-2 text-sm",
                  active
                    ? "bg-gold text-accent-foreground font-semibold"
                    : "hover:bg-sidebar-accent",
                )}
              >
                <NavIcon size={19} />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-sidebar-border">
          <div className="flex gap-3 items-center">
            <Avatar name={displayName} className="w-10 h-10" />
            <div>
              <p className="text-sm font-semibold">{displayName}</p>
              <p className="text-xs opacity-75">{state.role}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            <Button
              variant="outline"
              size="sm"
              className="bg-transparent text-primary-foreground border-gold hover:bg-sidebar-accent hover:text-primary-foreground"
              asChild
            >
              <Link to="/app">
                <Smartphone />
                Member
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="bg-transparent text-primary-foreground border-gold hover:bg-sidebar-accent hover:text-primary-foreground"
              onClick={() => void logoutCurrentMember()}
            >
              <LogOut />
              Logout
            </Button>
          </div>
        </div>
      </aside>
      {open && (
        <button
          aria-label="Close menu"
          className="fixed inset-0 bg-foreground/40 z-40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="lg:ml-56">
        <header className="border-b px-5 lg:px-6 h-16 flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setOpen(!open)}
            title="Menu"
          >
            {open ? <X /> : <Menu />}
          </Button>
          <div className="min-w-0 flex-1">
            <p className="text-deep-green font-bold text-lg lg:text-2xl truncate">
              Council of Veterinary Surgeons of Zimbabwe
            </p>
            <p className="text-primary italic text-sm hidden sm:block">
              Registrar Portal — Professional Regulation. Public Confidence.
            </p>
          </div>
          <Button variant="ghost" size="icon" asChild className="relative" title="Pending actions">
            <Link to="/admin">
              <Bell />
              {pending > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-destructive text-destructive-foreground text-[10px] rounded-full w-4 h-4 flex items-center justify-center">
                  {pending}
                </span>
              )}
            </Link>
          </Button>
          <span className="hidden md:flex border rounded-md px-3 py-2 text-sm gap-2 items-center">
            <CalendarDays size={16} />
            {today}
          </span>
        </header>
        <main className="p-4 lg:p-6 max-w-7xl">
          {state.error && (
            <p
              role="alert"
              className="mb-4 rounded-md border border-destructive p-3 text-sm text-destructive"
            >
              {state.error}
            </p>
          )}
          <div className="flex flex-wrap gap-3 justify-between items-start mb-4">
            <div className="flex gap-3 items-center">
              <Icon className="text-deep-green" size={30} />
              <div>
                <h1 className="text-xl font-bold">{title}</h1>
                <p className="text-sm text-muted-foreground">{subtitle}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">{actions}</div>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("border rounded-lg bg-background", className)}>{children}</section>;
}

export function Table({
  head,
  children,
  searchable = false,
}: {
  head: string[];
  children: ReactNode;
  searchable?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const collectText = (node: ReactNode): string => {
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(collectText).join(" ");
    if (isValidElement<{ children?: ReactNode }>(node)) {
      return collectText(node.props.children);
    }
    return "";
  };

  const allRows = Array.isArray(children) ? children : [children];
  const normalizedQuery = query.trim().toLowerCase();
  const filteredRows =
    searchable && normalizedQuery
      ? allRows.filter((row) => collectText(row).toLowerCase().includes(normalizedQuery))
      : allRows;
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / 6));
  const safePage = Math.min(page, pageCount);
  const visibleRows = filteredRows.slice((safePage - 1) * 6, safePage * 6);

  useEffect(() => {
    setPage(1);
  }, [query, children]);

  return (
    <div className="space-y-3">
      {searchable && (
        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search this table..."
            aria-label="Search this table"
            className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/20"
          />
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              {head.map((heading) => (
                <th key={heading} className="px-4 py-2.5 font-semibold">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="[&_td]:px-4 [&_td]:py-2.5 [&_tr]:border-t">{visibleRows}</tbody>
        </table>
      </div>
      {filteredRows.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">No matching records.</p>
      )}
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {filteredRows.length === 0
            ? "0 entries"
            : `${(safePage - 1) * 6 + 1}-${Math.min(safePage * 6, filteredRows.length)} of ${filteredRows.length} entries`}
        </p>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={safePage <= 1}
            onClick={() => setPage(safePage - 1)}
            aria-label="Previous table page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          {Array.from({ length: pageCount }, (_, index) => index + 1)
            .filter(
              (number) =>
                pageCount <= 5 ||
                number === 1 ||
                number === pageCount ||
                Math.abs(number - safePage) <= 1,
            )
            .map((number, index, numbers) => (
              <div key={number} className="flex items-center gap-1">
                {index > 0 && number - numbers[index - 1] > 1 && (
                  <span className="px-1 text-xs text-muted-foreground">...</span>
                )}
                <Button
                  variant={number === safePage ? "default" : "outline"}
                  size="icon"
                  className="h-8 w-8 text-xs"
                  onClick={() => setPage(number)}
                  aria-label={`Table page ${number}`}
                >
                  {number}
                </Button>
              </div>
            ))}
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={safePage >= pageCount}
            onClick={() => setPage(safePage + 1)}
            aria-label="Next table page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
