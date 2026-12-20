import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Home,
  Users,
  CreditCard,
  Wallet,
  Building2,
  UserPlus,
  FileText,
  Bell,
  ChevronRight,
  Eye,
  Pencil,
  Send,
  CheckCircle2,
  Download,
  AlertCircle,
  Clock,
  MoreHorizontal,
  Settings,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AdminLayout, Card, Table } from "./layout";
import {
  Avatar,
  Status,
  Modal,
  Field,
  inputClass,
  SearchBox,
  FilterBar,
  Empty,
  ReceiptButton,
  images,
} from "@/components/shared/ui";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { PracticeDetails } from "@/components/member/practice-profile";
import {
  useAppState,
  saveMember,
  setPaymentStatus,
  setPracticeStatus,
  sendRenewalReminders,
  publishSmsCampaign,
  savePaymentProduct,
  setPaymentProductActive,
  updateSettings,
  recordManualMemberPayment,
  signedMemberFileUrl,
  deleteMember,
  deleteMemberSubscription,
  deletePayment,
  deletePaymentProduct,
  deletePractice,
  isAdminRole,
} from "@/lib/app-store";
import { money, fmtDate, fmtLong, timeAgo } from "@/lib/format";
import { downloadReceiptPdf } from "@/lib/receipt";
import type { Member, Payment, PaymentProduct, Practice } from "@/lib/types";

export function DashboardPage() {
  const s = useAppState();
  const [activityOpen, setActivityOpen] = useState(false);
  const paid = s.members.filter((member) => member.subscription === "Paid").length;
  const pendingPay = s.payments.filter((p) => p.status === "Pending");
  const pendingPr = s.practices.filter((p) => p.status === "Pending Review");
  const attention = s.members.filter((m) => ["Suspended", "Lapsed", "Pending"].includes(m.status));
  const stats = [
    {
      n: s.members.length,
      l: "Registered Veterinary Surgeons",
      I: Users,
      bg: "bg-soft-green",
      to: "/admin/members",
    },
    {
      n: paid,
      l: "Active Subscriptions",
      I: CreditCard,
      bg: "bg-soft-green",
      to: "/admin/subscriptions",
    },
    {
      n: pendingPay.length,
      l: "Pending Payments",
      I: Wallet,
      bg: "bg-cream",
      to: "/admin/payments",
    },
    {
      n: s.practices.length,
      l: "Registered Practices",
      I: Building2,
      bg: "bg-cream",
      to: "/admin/practices",
    },
  ] as const;
  const activity = [
    ...s.payments.slice(0, 4).map((p) => ({
      t: `${p.status === "Paid" ? "Payment received" : "Payment submitted"} – ${p.memberName}`,
      sub: `Ref: ${p.reference}`,
      d: p.date,
      I: Wallet,
    })),
    ...s.practices.slice(0, 3).map((p) => ({
      t: `Practice registration – ${p.name}`,
      sub: p.city,
      d: p.submitted,
      I: Building2,
    })),
    ...s.members
      .filter(
        (m) => m.registeredOn >= new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10),
      )
      .map((m) => ({
        t: `Member registered – ${m.name}`,
        sub: m.regNo,
        d: m.registeredOn,
        I: UserPlus,
      })),
  ]
    .sort((a, b) => b.d.localeCompare(a.d))
    .slice(0, 6);
  return (
    <AdminLayout
      title="Dashboard"
      subtitle="Overview of the CVSZ platform"
      icon={Home}
      actions={
        <Sheet open={activityOpen} onOpenChange={setActivityOpen}>
          <SheetTrigger asChild>
            <Button variant="outline">
              <Clock />
              Recent Activity
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="flex h-full w-full max-w-md flex-col gap-0 overflow-hidden p-0 sm:max-w-md"
          >
            <SheetHeader className="border-b px-6 py-5 pr-14 text-left">
              <SheetTitle>Recent Activity</SheetTitle>
              <SheetDescription>
                Recent payments, practice registrations, and new members.
              </SheetDescription>
            </SheetHeader>
            <ul className="flex-1 divide-y overflow-y-auto px-6">
              {activity.length ? (
                activity.map((item) => (
                  <li key={`${item.d}-${item.t}`} className="flex items-center gap-3 py-4">
                    <item.I className="shrink-0 text-primary" size={20} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.t}</p>
                      <p className="text-xs text-muted-foreground">{item.sub}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {fmtDate(item.d)}
                    </span>
                  </li>
                ))
              ) : (
                <li className="py-6 text-sm text-muted-foreground">No recent activity.</li>
              )}
            </ul>
            <div className="border-t p-4">
              <Button variant="outline" className="w-full" asChild>
                <Link to="/admin/payments" onClick={() => setActivityOpen(false)}>
                  View Payments <ChevronRight />
                </Link>
              </Button>
            </div>
          </SheetContent>
        </Sheet>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((item) => (
          <Link
            to={item.to}
            key={item.l}
            className={`${item.bg} flex items-center gap-3 rounded-lg p-3.5 hover:ring-1 hover:ring-primary`}
          >
            <item.I size={30} className="shrink-0 text-deep-green" />
            <div>
              <p className="text-2xl font-bold">{item.n.toLocaleString()}</p>
              <p className="mt-1 text-xs">{item.l}</p>
            </div>
          </Link>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 text-base font-bold">Pending Actions</h2>
          <div className="space-y-2">
            <Link
              to="/admin/payments"
              search={{ status: "Pending" }}
              className="flex items-center gap-3 rounded-md bg-warning-soft p-4"
            >
              <Wallet className="text-warning" />
              <div className="flex-1">
                <p className="text-sm font-semibold">{pendingPay.length} payments pending</p>
                <p className="text-xs text-muted-foreground">
                  Check provider status or review manual entries
                </p>
              </div>
              <ChevronRight />
            </Link>
            <Link
              to="/admin/practices"
              search={{ status: "Pending Review" }}
              className="flex items-center gap-3 rounded-md bg-soft-green p-4"
            >
              <Building2 className="text-primary" />
              <div className="flex-1">
                <p className="text-sm font-semibold">
                  {pendingPr.length} practices awaiting approval
                </p>
                <p className="text-xs text-muted-foreground">Review submitted details</p>
              </div>
              <ChevronRight />
            </Link>
            <Link
              to="/admin/members"
              search={{ status: "Suspended" }}
              className="flex items-center gap-3 rounded-md bg-danger-soft p-4"
            >
              <AlertCircle className="text-destructive" />
              <div className="flex-1">
                <p className="text-sm font-semibold">
                  {attention.length} members requiring attention
                </p>
                <p className="text-xs text-muted-foreground">Lapsed, suspended or pending</p>
              </div>
              <ChevronRight />
            </Link>
          </div>
        </Card>
        <Card className="overflow-hidden">
          <h2 className="bg-deep-green p-4 text-lg font-bold text-primary-foreground">
            Quick Actions
          </h2>
          {(
            [
              ["Add Member", "/admin/members", UserPlus],
              ["Manage Subscriptions", "/admin/subscriptions", CreditCard],
              ["Publish Gazette", "/admin/gazette", FileText],
              ["Send Notification", "/admin/notifications", Bell],
            ] as const
          ).map(([label, to, Icon]) => (
            <Link
              key={label}
              to={to}
              className="flex items-center gap-3 border-t px-5 py-3.5 text-sm font-medium hover:bg-muted"
            >
              <Icon className="text-deep-green" size={20} />
              {label}
              <ChevronRight className="ml-auto" size={17} />
            </Link>
          ))}
        </Card>
      </div>
      <div className="relative mt-4 h-28 overflow-hidden rounded-lg border">
        <img
          src={images.cattle}
          alt="Cattle grazing"
          loading="lazy"
          className="h-full w-full object-cover"
        />
        <p className="absolute inset-y-0 right-0 flex max-w-xs items-center bg-background/90 px-6 text-sm font-semibold text-deep-green">
          Supporting Veterinary Excellence in Zimbabwe
        </p>
      </div>
    </AdminLayout>
  );
}

const blank: Omit<Member, "id"> = {
  name: "",
  regNo: "",
  email: "",
  phone: "",
  whatsappNotifications: false,
  province: "",
  category: "",
  status: "Pending",
  subscription: "Outstanding",
  paidUntil: "",
  registeredOn: new Date().toISOString().slice(0, 10),
  qualifications: [],
  address: "",
  idNumber: "",
};
export function MembersPage({
  q,
  status,
  set,
}: {
  q: string;
  status: string;
  set: (k: "q" | "status", v: string) => void;
}) {
  const s = useAppState();
  const [edit, setEdit] = useState<Partial<Member> | null>(null);
  const [view, setView] = useState<Member | null>(null);
  const [recordPayment, setRecordPayment] = useState<Member | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const rows = s.members.filter(
    (m) =>
      (status === "All" || m.status === status) &&
      `${m.name} ${m.regNo} ${m.email} ${m.province}`.toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <AdminLayout
      title="Members"
      subtitle={`${s.members.length} member records`}
      icon={Users}
      actions={
        <Button onClick={() => setEdit(blank)}>
          <UserPlus />
          Add Member
        </Button>
      }
    >
      <div className="grid md:grid-cols-[1fr_auto] gap-3 mb-4">
        <SearchBox
          value={q}
          onChange={(v) => set("q", v)}
          placeholder="Search name, registration no. or email…"
        />
        <FilterBar
          value={status}
          options={["All", "Active", "Pending", "Lapsed", "Suspended"]}
          onChange={(v) => set("status", v)}
        />
      </div>
      <Table
        head={["Member", "Registration No.", "Province", "Category", "Status", "Subscription", ""]}
      >
        {rows.map((m) => (
          <tr key={m.id}>
            <td>
              <div className="flex gap-3 items-center">
                <Avatar
                  name={m.name}
                  {...(m.photo ? { photo: m.photo } : {})}
                  className="w-9 h-9"
                />
                <div>
                  <p className="font-semibold">{m.name}</p>
                  <p className="text-xs text-muted-foreground">{m.email}</p>
                </div>
              </div>
            </td>
            <td>{m.regNo}</td>
            <td>{m.province}</td>
            <td className="text-xs">{m.category}</td>
            <td>
              <Status value={m.status} />
            </td>
            <td>
              <Status value={m.subscription} />
            </td>
            <td>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" title={`Actions for ${m.name}`}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setView(m)}>
                    <Eye />
                    View details
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setEdit(m)}>
                    <Pencil />
                    Edit member
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setRecordPayment(m)}>
                    <CreditCard />
                    Record Payment
                  </DropdownMenuItem>
                  {isAdminRole(s.role) && (
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setDeleteTarget(m)}
                    >
                      <Trash2 />
                      Delete member
                    </DropdownMenuItem>
                  )}
                  {(["Active", "Suspended", "Lapsed"] as const)
                    .filter((x) => x !== m.status)
                    .map((x) => (
                      <DropdownMenuItem
                        key={x}
                        onClick={async () => {
                          try {
                            await saveMember({ ...m, status: x });
                            toast.success(`${m.name} marked ${x}`);
                          } catch (cause) {
                            toast.error(
                              cause instanceof Error ? cause.message : "Unable to update member.",
                            );
                          }
                        }}
                      >
                        Mark {x}
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </td>
          </tr>
        ))}
      </Table>
      {!rows.length && <Empty />}
      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit?.id ? "Edit Member" : "Add Member"}
      >
        {edit && (
          <form
            className="grid sm:grid-cols-2 gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const g = (k: string) => String(f.get(k) ?? "").trim();
              const reg = g("regNo");
              if (!/^CVSZ\/\d{4,6}$/.test(reg)) {
                toast.error("Registration number must look like CVSZ/12345");
                return;
              }
              if (s.members.some((m) => m.regNo === reg && m.id !== edit.id)) {
                toast.error("That registration number is already in use");
                return;
              }
              try {
                await saveMember({
                  ...blank,
                  ...edit,
                  name: g("name"),
                  regNo: reg,
                  email: g("email"),
                  phone: g("phone"),
                  province: g("province"),
                  category: g("category"),
                  status: g("status") as Member["status"],
                });
                toast.success(edit.id ? "Member updated" : "Member added");
                setEdit(null);
              } catch (cause) {
                toast.error(cause instanceof Error ? cause.message : "Unable to save member.");
              }
            }}
          >
            <Field label="Full name *">
              <input name="name" required defaultValue={edit.name} className={inputClass} />
            </Field>
            <Field label="Registration No. *">
              <input name="regNo" required defaultValue={edit.regNo} className={inputClass} />
            </Field>
            <Field label="Email *">
              <input
                name="email"
                type="email"
                required
                defaultValue={edit.email}
                className={inputClass}
              />
            </Field>
            <Field label="Phone *">
              <input
                name="phone"
                required
                minLength={8}
                defaultValue={edit.phone}
                readOnly={Boolean(edit.id)}
                className={inputClass}
              />
            </Field>
            {edit.id && (
              <p className="text-xs text-muted-foreground sm:col-span-2 -mt-3">
                A member’s phone number is their sign-in ID. Contact the Council to change it.
              </p>
            )}
            <Field label="Province">
              <select name="province" defaultValue={edit.province} className={inputClass}>
                {[
                  "Harare",
                  "Bulawayo",
                  "Manicaland",
                  "Mashonaland Central",
                  "Mashonaland East",
                  "Mashonaland West",
                  "Masvingo",
                  "Matabeleland North",
                  "Matabeleland South",
                  "Midlands",
                ].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="Registration category">
              <select name="category" defaultValue={edit.category} className={inputClass}>
                {s.settings.categories.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <Field label="Registration status">
              <select name="status" defaultValue={edit.status} className={inputClass}>
                {["Active", "Pending", "Lapsed", "Suspended"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit">Save Member</Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!recordPayment}
        onClose={() => setRecordPayment(null)}
        title={recordPayment ? `Record payment for ${recordPayment.name}` : "Record Payment"}
        description="Record a collected payment and activate or renew the member subscription."
      >
        {recordPayment && (
          <form
            className="grid sm:grid-cols-2 gap-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const amount = Number(form.get("amount"));
              const periodStart = String(form.get("periodStart"));
              const periodEnd = String(form.get("periodEnd"));
              const paidAt = String(form.get("paidAt"));
              const method = String(form.get("method")).trim();
              const proofFile = form.get("proofFile");
              if (!amount || amount <= 0) {
                toast.error("Enter a valid payment amount.");
                return;
              }
              if (!periodStart || !periodEnd || periodEnd < periodStart) {
                toast.error("Enter a valid subscription period.");
                return;
              }
              try {
                const result = await recordManualMemberPayment({
                  memberId: recordPayment.id,
                  amount,
                  method,
                  periodStart,
                  periodEnd,
                  paidAt: new Date(paidAt).toISOString(),
                  ...(proofFile instanceof File && proofFile.size ? { proofFile } : {}),
                });
                downloadReceiptPdf({
                  reference: result.reference,
                  memberName: recordPayment.name,
                  description: `Annual subscription ${periodStart.slice(0, 4)} - ${periodEnd.slice(0, 4)}`,
                  amount,
                  date: fmtLong(paidAt.slice(0, 10)),
                  method,
                  status: "Paid",
                });
                if (result.proofError || result.notificationError) {
                  const errors = [
                    result.proofError,
                    result.notificationError
                      ? `Email/SMS notification failed: ${result.notificationError}`
                      : undefined,
                  ].filter(Boolean);
                  toast.error(
                    `Payment was recorded and receipt generated. ${errors.join(" ")}`,
                  );
                } else {
                  toast.success("Payment recorded, subscription activated, and member notified.");
                }
                setRecordPayment(null);
              } catch (cause) {
                toast.error(cause instanceof Error ? cause.message : "Unable to record payment.");
              }
            }}
          >
            <Field label="Amount (USD) *">
              <input
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                defaultValue={s.settings.annualFee}
                className={inputClass}
              />
            </Field>
            <Field label="Payment method *">
              <select name="method" required defaultValue="Cash" className={inputClass}>
                <option>Cash</option>
                <option>EcoCash</option>
                <option>Innbucks</option>
                <option>Bank Transfer</option>
                <option>Card</option>
                <option>Other</option>
              </select>
            </Field>
            <Field label="Period start *">
              <input
                name="periodStart"
                type="date"
                required
                defaultValue={s.settings.periodStart}
                className={inputClass}
              />
            </Field>
            <Field label="Period end *">
              <input
                name="periodEnd"
                type="date"
                required
                defaultValue={s.settings.periodEnd}
                className={inputClass}
              />
            </Field>
            <Field label="Payment date *">
              <input
                name="paidAt"
                type="datetime-local"
                required
                defaultValue={new Date().toISOString().slice(0, 16)}
                className={inputClass}
              />
            </Field>
            <Field label="Proof of payment (optional, PDF or image; max 5 MB)">
              <input
                name="proofFile"
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className={inputClass}
              />
            </Field>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRecordPayment(null)}>
                Cancel
              </Button>
              <Button type="submit">
                <Download />
                Record & Download Receipt
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!view}
        onClose={() => setView(null)}
        title={view?.name ?? ""}
        description={view?.regNo}
      >
        {view && (
          <div className="space-y-5 text-sm">
            <div className="flex gap-2">
              <Status value={view.status} />
              <Status value={view.subscription} />
            </div>
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["Email", view.email],
                ["Phone", view.phone],
                ["Province", view.province],
                ["Category", view.category],
                ["Registered", fmtLong(view.registeredOn)],
                ["Paid until", fmtLong(view.paidUntil)],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="font-medium break-words">{v}</dd>
                </div>
              ))}
            </dl>
            <div>
              <h3 className="font-semibold mb-2">Subscription history</h3>
              {s.payments
                .filter((p) => p.memberId === view.id)
                .map((p) => (
                  <div key={p.id} className="flex justify-between border-b py-2">
                    <span>{p.description}</span>
                    <span className="flex gap-2 items-center">
                      {money(p.amount)}
                      <Status value={p.status} />
                    </span>
                  </div>
                ))}
              {!s.payments.some((p) => p.memberId === view.id) && (
                <p className="text-muted-foreground">No payments recorded</p>
              )}
            </div>
            <div>
              <h3 className="font-semibold mb-2">Registered practices</h3>
              {s.practices
                .filter((p) => p.memberId === view.id)
                .map((p) => (
                  <div key={p.id} className="flex justify-between border-b py-2">
                    <span>{p.name}</span>
                    <Status value={p.status} />
                  </div>
                ))}
              {!s.practices.some((p) => p.memberId === view.id) && (
                <p className="text-muted-foreground">No practices registered</p>
              )}
            </div>
            <Button
              variant="outline"
              onClick={() => {
                setEdit(view);
                setView(null);
              }}
            >
              <Pencil />
              Edit Member
            </Button>
          </div>
        )}
      </Modal>
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the member and their payment and subscription history,
              practices, community posts, comments, and member notifications. Audit and provider
              delivery logs are retained.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (event) => {
                event.preventDefault();
                if (!deleteTarget) return;
                try {
                  const warning = await deleteMember(deleteTarget.id);
                  if (warning) toast.error(warning);
                  else toast.success("Member and linked records deleted.");
                  setDeleteTarget(null);
                } catch (cause) {
                  toast.error(cause instanceof Error ? cause.message : "Unable to delete member.");
                }
              }}
            >
              Delete member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

export function SubscriptionsPage() {
  const s = useAppState();
  const [tab, setTab] = useState("All");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [fees, setFees] = useState(false);
  const [detail, setDetail] = useState<Member | null>(null);
  const [recordPayment, setRecordPayment] = useState<Member | null>(null);
  const [productsOpen, setProductsOpen] = useState(false);
  const [subscriptionDeleteTarget, setSubscriptionDeleteTarget] = useState<Member | null>(null);
  const [productDeleteTarget, setProductDeleteTarget] = useState<PaymentProduct | null>(null);
  const rows = s.members.filter(
    (m) =>
      (tab === "All" || m.subscription === tab) &&
      `${m.name} ${m.regNo}`.toLowerCase().includes(q.toLowerCase()),
  );
  const counts = (["Paid", "Outstanding", "Overdue", "Pending Renewal"] as const).map(
    (k) => [k, s.members.filter((m) => m.subscription === k).length] as const,
  );
  const unpaid = rows.filter((m) => m.subscription !== "Paid");
  return (
    <AdminLayout
      title="Subscriptions"
      subtitle={`Annual fee ${money(s.settings.annualFee)} · Period ${s.settings.periodStart} – ${s.settings.periodEnd}`}
      icon={CreditCard}
      actions={
        <>
          <Button variant="outline" onClick={() => setFees(true)}>
            <Settings />
            Fees & Periods
          </Button>
          <Button variant="outline" onClick={() => setProductsOpen(true)}>
            Manage Payment Items
          </Button>
          <Button
            variant="gold"
            disabled={!sel.length}
            onClick={async () => {
              try {
                const result = await sendRenewalReminders(sel);
                toast.success(
                  `In-app reminders created; email ${result.sent} sent, SMS ${result.smsSent} sent. Email: ${result.failed} failed, ${result.skipped} skipped; SMS: ${result.smsFailed} failed, ${result.smsSkipped} skipped.`,
                );
                setSel([]);
              } catch (cause) {
                toast.error(cause instanceof Error ? cause.message : "Unable to create reminders.");
              }
            }}
          >
            <Send />
            In-app Reminders ({sel.length})
          </Button>
          <Button
            variant="outline"
            disabled={!sel.length}
            onClick={async () => {
              try {
                const result = await publishSmsCampaign({
                  title: "Subscription Renewal Reminder",
                  body: `Your annual CVSZ subscription of ${money(s.settings.annualFee)} is due. Please renew to remain on the register.`,
                  category: "Subscription Reminders",
                  recipients: "Selected members",
                  memberIds: sel,
                });
                if (result.failed) {
                  toast.error(`SMS submitted to ${result.sent}; ${result.failed} failed.`);
                } else {
                  toast.success(`SMS reminders submitted to ${result.sent} members.`);
                }
              } catch (cause) {
                toast.error(
                  cause instanceof Error ? cause.message : "Unable to send SMS reminders.",
                );
              }
            }}
          >
            <Send />
            SMS Reminders ({sel.length})
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-5">
        {counts.map(([k, n]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-lg p-4 text-left border ${tab === k ? "border-primary bg-soft-green" : ""}`}
          >
            <p className="text-2xl font-bold">{n}</p>
            <p className="text-xs text-muted-foreground">{k}</p>
          </button>
        ))}
      </div>
      <div className="grid md:grid-cols-[1fr_auto] gap-3 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search members…" />
        <FilterBar
          value={tab}
          options={["All", "Paid", "Outstanding", "Overdue", "Pending Renewal"]}
          onChange={setTab}
        />
      </div>
      <Table head={["", "Member", "Status", "Paid until", "Amount due", ""]}>
        {rows.map((m) => (
          <tr key={m.id}>
            <td>
              <input
                type="checkbox"
                aria-label={`Select ${m.name}`}
                disabled={m.subscription === "Paid"}
                checked={sel.includes(m.id)}
                onChange={(e) =>
                  setSel(e.target.checked ? [...sel, m.id] : sel.filter((x) => x !== m.id))
                }
                className="accent-primary"
              />
            </td>
            <td>
              <p className="font-semibold">{m.name}</p>
              <p className="text-xs text-muted-foreground">{m.regNo}</p>
            </td>
            <td>
              <Status value={m.subscription} />
            </td>
            <td>{fmtDate(m.paidUntil)}</td>
            <td className="font-semibold">
              {m.subscription === "Paid"
                ? money(0)
                : money(
                    s.settings.annualFee + (m.subscription === "Overdue" ? s.settings.lateFee : 0),
                  )}
            </td>
            <td>
              <div className="flex justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={() => setDetail(m)}>
                  <Eye />
                  View
                </Button>
                <Button variant="outline" size="sm" onClick={() => setRecordPayment(m)}>
                  <CreditCard />
                  Record Payment
                </Button>
                {isAdminRole(s.role) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive"
                    title="Delete subscription history"
                    onClick={() => setSubscriptionDeleteTarget(m)}
                  >
                    <Trash2 />
                    Delete Subscription
                  </Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>
      {!rows.length && <Empty />}
      <Card className="p-4 mt-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-bold">Additional Payment Items</h2>
            <p className="text-xs text-muted-foreground mt-1">
              Optional charges are recorded separately and do not replace the mandatory annual
              subscription.
            </p>
          </div>
          <Button variant="outline" onClick={() => setProductsOpen(true)}>
            Manage Items
          </Button>
        </div>
        <div className="divide-y mt-3">
          {s.paymentProducts.map((product) => (
            <div key={product.id} className="py-3 flex items-center gap-3">
              <div className="flex-1">
                <p className="font-semibold text-sm">
                  {product.name} · {money(product.amount)}
                </p>
                {product.description && (
                  <p className="text-xs text-muted-foreground">{product.description}</p>
                )}
              </div>
              <Status value={product.active ? "Active" : "Inactive"} />
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  try {
                    await setPaymentProductActive(product.id, !product.active);
                    toast.success(
                      product.active ? "Payment item deactivated." : "Payment item activated.",
                    );
                  } catch (cause) {
                    toast.error(
                      cause instanceof Error ? cause.message : "Unable to update payment item.",
                    );
                  }
                }}
              >
                {product.active ? "Deactivate" : "Activate"}
              </Button>
              {isAdminRole(s.role) && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-destructive"
                  title={`Delete ${product.name}`}
                  onClick={() => setProductDeleteTarget(product)}
                >
                  <Trash2 />
                </Button>
              )}
            </div>
          ))}
          {!s.paymentProducts.length && (
            <p className="py-3 text-sm text-muted-foreground">No additional payment items yet.</p>
          )}
        </div>
      </Card>
      {unpaid.length > 0 && (
        <Button variant="link" className="mt-3" onClick={() => setSel(unpaid.map((m) => m.id))}>
          Select all {unpaid.length} unpaid members
        </Button>
      )}
      <Modal open={fees} onClose={() => setFees(false)} title="Subscription Fees & Periods">
        <form
          className="grid sm:grid-cols-2 gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const fee = Number(f.get("fee"));
            if (!(fee > 0)) {
              toast.error("Enter a valid fee");
              return;
            }
            try {
              await updateSettings({
                annualFee: fee,
                lateFee: Number(f.get("late")),
                periodStart: String(f.get("start")),
                periodEnd: String(f.get("end")),
                gracePeriodDays: Number(f.get("grace")),
              });
              toast.success("Subscription settings saved");
              setFees(false);
            } catch (cause) {
              toast.error(
                cause instanceof Error ? cause.message : "Unable to save subscription settings.",
              );
            }
          }}
        >
          <Field label="Annual fee (USD)">
            <input
              name="fee"
              type="number"
              min={1}
              step="0.01"
              required
              defaultValue={s.settings.annualFee}
              className={inputClass}
            />
          </Field>
          <Field label="Late penalty (USD)">
            <input
              name="late"
              type="number"
              min={0}
              required
              defaultValue={s.settings.lateFee}
              className={inputClass}
            />
          </Field>
          <Field label="Period starts">
            <input
              name="start"
              required
              defaultValue={s.settings.periodStart}
              className={inputClass}
            />
          </Field>
          <Field label="Period ends">
            <input name="end" required defaultValue={s.settings.periodEnd} className={inputClass} />
          </Field>
          <Field label="Grace period (days)">
            <input
              name="grace"
              type="number"
              min={0}
              required
              defaultValue={s.settings.gracePeriodDays}
              className={inputClass}
            />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit">Save Settings</Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={productsOpen}
        onClose={() => setProductsOpen(false)}
        title="Manage Additional Payment Items"
      >
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const formElement = event.currentTarget;
            const form = new FormData(formElement);
            const amount = Number(form.get("amount"));
            if (!(amount > 0)) {
              toast.error("Enter a valid payment amount.");
              return;
            }
            try {
              await savePaymentProduct({
                name: String(form.get("name")),
                description: String(form.get("description")),
                amount,
              });
              toast.success("Payment item added.");
              formElement.reset();
            } catch (cause) {
              toast.error(cause instanceof Error ? cause.message : "Unable to add payment item.");
            }
          }}
        >
          <Field label="Item name">
            <input name="name" required minLength={3} maxLength={100} className={inputClass} />
          </Field>
          <Field label="Description">
            <textarea name="description" maxLength={300} rows={2} className={inputClass} />
          </Field>
          <Field label="Amount (USD)">
            <input
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              required
              className={inputClass}
            />
          </Field>
          <Button type="submit">Add Payment Item</Button>
        </form>
      </Modal>
      <Modal
        open={!!recordPayment}
        onClose={() => setRecordPayment(null)}
        title={recordPayment ? `Record payment for ${recordPayment.name}` : "Record Payment"}
        description="Record a collected payment and activate or renew the member subscription."
      >
        {recordPayment && (
          <form
            className="grid sm:grid-cols-2 gap-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const amount = Number(form.get("amount"));
              const periodStart = String(form.get("periodStart"));
              const periodEnd = String(form.get("periodEnd"));
              const paidAt = String(form.get("paidAt"));
              const method = String(form.get("method"));
              const proofFile = form.get("proofFile");
              if (!amount || amount <= 0) {
                toast.error("Enter a valid payment amount.");
                return;
              }
              if (!periodStart || !periodEnd || periodEnd < periodStart) {
                toast.error("Enter a valid subscription period.");
                return;
              }
              try {
                const result = await recordManualMemberPayment({
                  memberId: recordPayment.id,
                  amount,
                  method,
                  periodStart,
                  periodEnd,
                  paidAt: new Date(paidAt).toISOString(),
                  ...(proofFile instanceof File && proofFile.size ? { proofFile } : {}),
                });
                downloadReceiptPdf({
                  reference: result.reference,
                  memberName: recordPayment.name,
                  description: `Annual subscription ${periodStart.slice(0, 4)} - ${periodEnd.slice(0, 4)}`,
                  amount,
                  date: fmtLong(paidAt.slice(0, 10)),
                  method,
                  status: "Paid",
                });
                if (result.proofError || result.notificationError) {
                  const errors = [
                    result.proofError,
                    result.notificationError
                      ? `Email/SMS notification failed: ${result.notificationError}`
                      : undefined,
                  ].filter(Boolean);
                  toast.error(
                    `Payment was recorded and receipt generated. ${errors.join(" ")}`,
                  );
                } else {
                  toast.success("Payment recorded. The member has been notified.");
                }
                setRecordPayment(null);
              } catch (cause) {
                toast.error(cause instanceof Error ? cause.message : "Unable to record payment.");
              }
            }}
          >
            <Field label="Amount (USD) *">
              <input
                name="amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                defaultValue={s.settings.annualFee}
                className={inputClass}
              />
            </Field>
            <Field label="Payment method *">
              <select name="method" required defaultValue="Cash" className={inputClass}>
                <option>Cash</option>
                <option>EcoCash</option>
                <option>Innbucks</option>
                <option>Bank Transfer</option>
                <option>Card</option>
                <option>Other</option>
              </select>
            </Field>
            <Field label="Period start *">
              <input
                name="periodStart"
                type="date"
                required
                defaultValue={s.settings.periodStart}
                className={inputClass}
              />
            </Field>
            <Field label="Period end *">
              <input
                name="periodEnd"
                type="date"
                required
                defaultValue={s.settings.periodEnd}
                className={inputClass}
              />
            </Field>
            <Field label="Payment date *">
              <input
                name="paidAt"
                type="datetime-local"
                required
                defaultValue={new Date().toISOString().slice(0, 16)}
                className={inputClass}
              />
            </Field>
            <Field label="Proof of payment (optional, PDF or image; max 5 MB)">
              <input
                name="proofFile"
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className={inputClass}
              />
            </Field>
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRecordPayment(null)}>
                Cancel
              </Button>
              <Button type="submit">
                <Download />
                Record & Download Receipt
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={`Subscription – ${detail?.name ?? ""}`}
      >
        {detail && (
          <div className="space-y-3 text-sm">
            <Status value={detail.subscription} />
            <p>
              Valid until <strong>{fmtLong(detail.paidUntil)}</strong>
            </p>
            {s.payments
              .filter((p) => p.memberId === detail.id)
              .map((p) => (
                <div key={p.id} className="flex justify-between border-b py-2">
                  <span>
                    {p.description}
                    <br />
                    <small className="text-muted-foreground">
                      {fmtDate(p.date)} · {p.reference}
                    </small>
                  </span>
                  <Status value={p.status} />
                </div>
              ))}
            {detail.subscription !== "Paid" && (
              <Button
                onClick={async () => {
                  try {
                    const result = await sendRenewalReminders([detail.id]);
                    toast.success(
                      `In-app reminder created; email ${result.sent ? "sent" : "skipped"}, SMS ${result.smsSent ? "sent" : "skipped"}.`,
                    );
                  } catch (cause) {
                    toast.error(
                      cause instanceof Error ? cause.message : "Unable to create reminder.",
                    );
                  }
                }}
              >
                <Send />
                Send Reminder
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => {
                setRecordPayment(detail);
                setDetail(null);
              }}
            >
              <CreditCard />
              Record Payment
            </Button>
          </div>
        )}
      </Modal>
      <AlertDialog
        open={!!subscriptionDeleteTarget}
        onOpenChange={(open) => !open && setSubscriptionDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {subscriptionDeleteTarget?.name}'s subscription history?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the subscription records and resets their current
              subscription status to Outstanding. Payment records are not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (event) => {
                event.preventDefault();
                if (!subscriptionDeleteTarget) return;
                try {
                  await deleteMemberSubscription(subscriptionDeleteTarget.id);
                  toast.success("Subscription history deleted.");
                  setSubscriptionDeleteTarget(null);
                } catch (cause) {
                  toast.error(
                    cause instanceof Error
                      ? cause.message
                      : "Unable to delete subscription history.",
                  );
                }
              }}
            >
              Delete subscription history
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog
        open={!!productDeleteTarget}
        onOpenChange={(open) => !open && setProductDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {productDeleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the payment item. Existing payment records are retained.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (event) => {
                event.preventDefault();
                if (!productDeleteTarget) return;
                try {
                  await deletePaymentProduct(productDeleteTarget.id);
                  toast.success("Payment item deleted.");
                  setProductDeleteTarget(null);
                } catch (cause) {
                  toast.error(
                    cause instanceof Error ? cause.message : "Unable to delete payment item.",
                  );
                }
              }}
            >
              Delete item
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

export function PaymentsAdminPage({
  q,
  status,
  set,
}: {
  q: string;
  status: string;
  set: (k: "q" | "status", v: string) => void;
}) {
  const s = useAppState();
  const [d, setD] = useState<Payment | null>(null);
  const [proofLink, setProofLink] = useState<{ paymentId: string; url: string } | null>(null);
  const [confirm, setConfirm] = useState<Payment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null);
  const rows = s.payments.filter(
    (p) =>
      (status === "All" || p.status === status) &&
      `${p.memberName} ${p.reference} ${p.method}`.toLowerCase().includes(q.toLowerCase()),
  );
  const cur = d ? (s.payments.find((p) => p.id === d.id) ?? d) : null;
  return (
    <AdminLayout title="Payments" subtitle="Verify and confirm member payments" icon={Wallet}>
      <div className="grid md:grid-cols-[1fr_auto] gap-3 mb-4">
        <SearchBox
          value={q}
          onChange={(v) => set("q", v)}
          placeholder="Search member, reference or method…"
        />
        <FilterBar
          value={status}
          options={["All", "Paid", "Pending", "Failed"]}
          onChange={(v) => set("status", v)}
        />
      </div>
      <Table head={["Member", "Reference", "Amount", "Date", "Method", "Status", ""]}>
        {rows.map((p) => (
          <tr key={p.id}>
            <td className="font-semibold">{p.memberName}</td>
            <td className="text-xs">{p.reference}</td>
            <td className="font-semibold">{money(p.amount)}</td>
            <td>{fmtDate(p.date)}</td>
            <td>{p.method}</td>
            <td>
              <Status value={p.status} />
            </td>
            <td className="whitespace-nowrap">
              <Button variant="ghost" size="sm" onClick={() => setD(p)}>
                <Eye />
                View
              </Button>
              {p.status === "Pending" && p.provider !== "paynow" && (
                <Button size="sm" onClick={() => setConfirm(p)}>
                  <CheckCircle2 />
                  Verify
                </Button>
              )}
              {isAdminRole(s.role) && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive"
                  aria-label={`Delete payment ${p.reference}`}
                  onClick={() => setDeleteTarget(p)}
                >
                  <Trash2 />
                </Button>
              )}
            </td>
          </tr>
        ))}
      </Table>
      {!rows.length && <Empty />}
      <Modal
        open={!!cur}
        onClose={() => {
          setD(null);
          setProofLink(null);
        }}
        title="Payment Details"
        description={cur?.reference}
      >
        {cur && (
          <div className="space-y-4 text-sm">
            <Status value={cur.status} />
            <p className="text-3xl font-bold text-primary">{money(cur.amount)}</p>
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["Member", cur.memberName],
                ["Description", cur.description],
                ["Date", fmtLong(cur.date)],
                ["Method", cur.method],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="text-muted-foreground">
              Provider: {cur.provider ?? "—"}. Status updates are recorded from the provider or
              verified manual entries.
            </p>
            {cur.proofPath && (
              <div className="space-y-2">
                <p className="font-medium">Proof of payment attached</p>
                {proofLink?.paymentId === cur.id ? (
                  <a
                    className="text-primary underline"
                    href={proofLink.url}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open proof of payment
                  </a>
                ) : (
                  <Button
                    variant="outline"
                    onClick={async () => {
                      try {
                        const proofPath = cur.proofPath;
                        if (!proofPath) return;
                        const url = await signedMemberFileUrl(proofPath);
                        setProofLink({ paymentId: cur.id, url });
                      } catch (cause) {
                        toast.error(
                          cause instanceof Error ? cause.message : "Unable to open payment proof.",
                        );
                      }
                    }}
                  >
                    Load secure proof link
                  </Button>
                )}
              </div>
            )}
            <div className="flex gap-2 flex-wrap">
              {cur.status === "Pending" && cur.provider !== "paynow" && (
                <>
                  <Button onClick={() => setConfirm(cur)}>
                    <CheckCircle2 />
                    Confirm Payment
                  </Button>
                  <Button
                    variant="outline"
                    onClick={async () => {
                      try {
                        await setPaymentStatus(cur.id, "Failed");
                        toast.success("Payment updated.");
                      } catch (cause) {
                        toast.error(
                          cause instanceof Error ? cause.message : "Unable to update payment.",
                        );
                      }
                    }}
                  >
                    Mark Failed
                  </Button>
                </>
              )}
              {cur.status === "Paid" && <ReceiptButton payment={cur} />}
            </div>
          </div>
        )}
      </Modal>
      <AlertDialog
        open={!!confirm}
        onOpenChange={(o) => {
          if (!o) setConfirm(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.memberName} · {confirm && money(confirm.amount)} · {confirm?.reference}. The
              member's subscription will be marked paid.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={async (event) => {
                event.preventDefault();
                if (!confirm) return;
                try {
                  await setPaymentStatus(confirm.id, "Paid");
                  toast.success("Payment verified.");
                  setConfirm(null);
                } catch (cause) {
                  toast.error(cause instanceof Error ? cause.message : "Unable to verify payment.");
                }
              }}
            >
              Confirm Payment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete payment {deleteTarget?.reference}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the payment record. Subscription history and provider, audit,
              and delivery logs are retained.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (event) => {
                event.preventDefault();
                if (!deleteTarget) return;
                try {
                  await deletePayment(deleteTarget.id);
                  toast.success("Payment deleted.");
                  setDeleteTarget(null);
                  if (d?.id === deleteTarget.id) setD(null);
                } catch (cause) {
                  toast.error(cause instanceof Error ? cause.message : "Unable to delete payment.");
                }
              }}
            >
              Delete payment
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}

export function PracticesAdminPage({
  q,
  status,
  set,
}: {
  q: string;
  status: string;
  set: (k: "q" | "status", v: string) => void;
}) {
  const s = useAppState();
  const [id, setId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [mode, setMode] = useState<"" | "info" | "reject">("");
  const [deleteTarget, setDeleteTarget] = useState<Practice | null>(null);
  const rows = s.practices.filter(
    (p) =>
      (status === "All" || p.status === status) &&
      `${p.name} ${p.city} ${p.memberName}`.toLowerCase().includes(q.toLowerCase()),
  );
  const p = s.practices.find((x) => x.id === id);
  const act = async (x: Practice, st: Practice["status"], n?: string) => {
    try {
      const email = await setPracticeStatus(x.id, st, n);
      toast.success(
        email.skipped
          ? `${x.name}: ${st}. No email address or phone number is recorded.`
          : `${x.name}: ${st}. Email ${email.sent ? "sent" : "skipped"}; SMS ${email.smsSent ? "sent" : "skipped"}.`,
      );
      setMode("");
      setNote("");
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Unable to update practice.");
    }
  };
  return (
    <AdminLayout
      title="Practices"
      subtitle="Review and approve veterinary surgery registrations"
      icon={Building2}
    >
      <div className="grid md:grid-cols-[1fr_auto] gap-3 mb-4">
        <SearchBox
          value={q}
          onChange={(v) => set("q", v)}
          placeholder="Search practice, city or member…"
        />
        <FilterBar
          value={status}
          options={[
            "All",
            "Pending Review",
            "Approved",
            "Requires Additional Information",
            "Rejected",
          ]}
          onChange={(v) => set("status", v)}
        />
      </div>
      <Table head={["Practice", "Member", "City", "Category", "Submitted", "Status", ""]}>
        {rows.map((x) => (
          <tr key={x.id}>
            <td className="font-semibold">{x.name}</td>
            <td>{x.memberName}</td>
            <td>{x.city}</td>
            <td className="text-xs">{x.category}</td>
            <td>{fmtDate(x.submitted)}</td>
            <td>
              <Status value={x.status} />
            </td>
            <td>
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setId(x.id);
                    setMode("");
                  }}
                >
                  <Eye />
                  Review
                </Button>
                {isAdminRole(s.role) && (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-destructive"
                    aria-label={`Delete practice ${x.name}`}
                    onClick={() => setDeleteTarget(x)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>
      {!rows.length && <Empty />}
      <Modal
        open={!!p}
        onClose={() => setId(null)}
        title={p?.name ?? ""}
        description="Practice registration review"
      >
        {p && (
          <>
            <PracticeDetails practice={p} />
            {mode ? (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (note.trim().length < 5) {
                    toast.error("Please add a short note for the member");
                    return;
                  }
                  act(
                    p,
                    mode === "info" ? "Requires Additional Information" : "Rejected",
                    note.trim(),
                  );
                }}
              >
                <Field
                  label={mode === "info" ? "What information is required?" : "Reason for rejection"}
                >
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    className={inputClass}
                  />
                </Field>
                <div className="flex gap-2">
                  <Button type="submit" variant={mode === "reject" ? "destructive" : "default"}>
                    {mode === "info" ? "Send Request" : "Reject Practice"}
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setMode("")}>
                    Cancel
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap gap-2 border-t pt-4">
                <Button disabled={p.status === "Approved"} onClick={() => act(p, "Approved")}>
                  <CheckCircle2 />
                  Approve
                </Button>
                <Button variant="outline" onClick={() => setMode("info")}>
                  Request Information
                </Button>
                <Button
                  variant="ghost"
                  className="text-destructive"
                  onClick={() => setMode("reject")}
                >
                  Reject
                </Button>
              </div>
            )}
          </>
        )}
      </Modal>
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleteTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the practice and its uploaded documents. Member records and
              retained audit logs are not deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (event) => {
                event.preventDefault();
                if (!deleteTarget) return;
                try {
                  const warning = await deletePractice(deleteTarget.id);
                  if (warning) toast.error(warning);
                  else toast.success("Practice deleted.");
                  setDeleteTarget(null);
                  if (id === deleteTarget.id) setId(null);
                } catch (cause) {
                  toast.error(
                    cause instanceof Error ? cause.message : "Unable to delete practice.",
                  );
                }
              }}
            >
              Delete practice
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
export { timeAgo };
