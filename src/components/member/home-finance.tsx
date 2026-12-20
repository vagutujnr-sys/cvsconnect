import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CalendarDays,
  Coins,
  CreditCard,
  MapPin,
  Users,
  Bell,
  UserRound,
  Grid2X2,
  Check,
  Megaphone,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MemberLayout } from "./layout";
import {
  Avatar,
  Status,
  SectionTitle,
  images,
  Modal,
  ReceiptButton,
  FilterBar,
  Empty,
  inputClass,
  Field,
  SearchBox,
} from "@/components/shared/ui";
import {
  refreshPaynowPaymentStatus,
  startPaynowPayment,
  useAppState,
  useCurrentMember,
} from "@/lib/app-store";
import { getPaynowTestModeFromSession } from "@/lib/paynow";
import { money, fmtDate, fmtLong } from "@/lib/format";
import {
  hasPaymentProfile,
  isEcoCashPhoneNumber,
  isSavedPaymentEmail,
  isVisibleInMemberPaymentHistory,
  PAYNOW_TEST_SCENARIOS,
  type PaynowTestScenario,
} from "@/lib/member-payment";
import type { Payment } from "@/lib/types";

export function HomePage() {
  const s = useAppState();
  const me = useCurrentMember();
  const highlight = s.posts[0];
  const tiles = [
    { label: "Payments", to: "/app/payments", icon: CreditCard },
    { label: "Practices", to: "/app/practices", icon: MapPin },
    { label: "Community", to: "/app/community", icon: Users },
    { label: "Notifications", to: "/app/notifications", icon: Bell },
    { label: "My Profile", to: "/app/profile", icon: UserRound },
    { label: "Membership Card", to: "/app/membership-card", icon: Grid2X2 },
  ] as const;
  return (
    <MemberLayout title="Home" home>
      <div className="flex items-center justify-between mb-5">
        <div>
          <p className="text-muted-foreground text-sm">Welcome,</p>
          <h1 className="text-xl font-bold">{me.name}</h1>
        </div>
        <Avatar name={me.name} {...(me.photo ? { photo: me.photo } : {})} className="w-12 h-12" />
      </div>
      <div className="grid lg:grid-cols-[1.05fr_1fr] gap-6">
        <div>
          <Link
            to="/app/membership-card"
            className="membership-surface rounded-lg text-primary-foreground p-5 flex items-center gap-4 min-h-32"
          >
            <span className="rounded-full w-12 h-12 bg-background text-primary flex items-center justify-center">
              <Check size={30} />
            </span>
            <div className="flex-1">
              <p className="text-xs opacity-85">Membership Status</p>
              <h2 className="text-2xl font-bold">{me.status}</h2>
              <p className="text-xs mt-1">Valid Until: {fmtDate(me.paidUntil)}</p>
            </div>
            <ShieldCheck size={48} className="opacity-15 hidden sm:block" />
          </Link>
          <div className="grid grid-cols-2 gap-3 my-4">
            <Link
              to="/app/subscriptions"
              className="flex gap-3 items-center p-3.5 border rounded-lg bg-background"
            >
              <CalendarDays className="text-primary shrink-0" size={25} />
              <div>
                <p className="text-[11px] text-muted-foreground">Next Renewal</p>
                <p className="text-xs font-semibold">{fmtDate(me.paidUntil)}</p>
              </div>
            </Link>
            <Link
              to="/app/subscriptions"
              className="flex gap-3 items-center p-3.5 border rounded-lg bg-background"
            >
              <Coins className="text-warm-gold shrink-0" size={26} />
              <div>
                <p className="text-[11px] text-muted-foreground">Annual Fee</p>
                <p className="font-bold text-sm">{money(s.settings.annualFee)}</p>
              </div>
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {tiles.map((t) => (
              <Link
                key={t.to}
                to={t.to}
                className="bg-background border rounded-lg flex flex-col items-center justify-center gap-2 p-4 min-h-24 hover:border-primary transition-colors"
              >
                <t.icon size={27} className="text-primary" />
                <span className="text-[11px] sm:text-xs font-semibold text-center">{t.label}</span>
              </Link>
            ))}
          </div>
          <div className="mt-5 p-4 bg-soft-green rounded-lg flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-primary font-medium">Annual subscription</p>
              <p className="text-sm font-semibold mt-1">{me.subscription}</p>
            </div>
            <Button variant="ghost" size="icon" asChild title="View subscription">
              <Link to="/app/subscriptions">
                <ChevronRight />
              </Link>
            </Button>
          </div>
        </div>
        <div>
          <SectionTitle
            title="Latest Council Updates"
            action={
              <Button variant="link" size="sm" asChild>
                <Link to="/app/notifications">
                  View All <ChevronRight />
                </Link>
              </Button>
            }
          />
          <div className="bg-background border rounded-lg overflow-hidden">
            {s.posts
              .filter((p) => p.official)
              .slice(0, 2)
              .map((p, i) => (
                <Link
                  key={p.id}
                  to="/app/community"
                  className={`flex gap-3 p-4 ${i ? "border-t" : ""}`}
                >
                  <span className="w-11 h-11 shrink-0 rounded-full bg-secondary flex items-center justify-center text-primary">
                    <Megaphone size={23} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm">{p.title}</h3>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{p.body}</p>
                    <p className="text-[10px] mt-2 text-muted-foreground">{fmtDate(p.date)}</p>
                  </div>
                  <ChevronRight size={17} className="shrink-0 text-muted-foreground self-center" />
                </Link>
              ))}
          </div>
          {!s.posts.some((p) => p.official) && <Empty text="No Council announcements" />}
          {highlight && (
            <div className="mt-6">
              <SectionTitle
                title="Community Highlights"
                action={
                  <Button variant="link" size="sm" asChild>
                    <Link to="/app/community">
                      View Feed <ChevronRight />
                    </Link>
                  </Button>
                }
              />
              <Link
                to="/app/community"
                className="bg-background border rounded-lg overflow-hidden block"
              >
                <div className="p-4">
                  <div className="flex gap-2 items-center">
                    <Avatar name={highlight.author} className="w-7 h-7" />
                    <p className="text-xs font-semibold">{highlight.author}</p>
                    <span className="text-[10px] text-muted-foreground ml-auto">
                      {highlight.category}
                    </span>
                  </div>
                  <h3 className="font-semibold text-sm mt-3">{highlight.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                    {highlight.body}
                  </p>
                </div>
              </Link>
            </div>
          )}
        </div>
      </div>
    </MemberLayout>
  );
}

export function PaymentFlow({ open, onClose }: { open: boolean; onClose: () => void }) {
  const s = useAppState();
  const me = useCurrentMember();
  const [starting, setStarting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [instructions, setInstructions] = useState("");
  const [innbucksInfo, setInnbucksInfo] = useState<{
    authorizationcode?: string;
    deep_link_url?: string;
  } | null>(null);
  const [paymentId, setPaymentId] = useState("");
  const [productId, setProductId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"ecocash" | "innbucks" | "card">("ecocash");
  const [paynowTestMode, setPaynowTestMode] = useState<boolean | null>(null);
  const [testModeError, setTestModeError] = useState("");
  const [testScenario, setTestScenario] = useState<PaynowTestScenario>("success");
  useEffect(() => {
    if (!open) return;
    let active = true;
    setPaynowTestMode(null);
    setTestModeError("");
    getPaynowTestModeFromSession()
      .then((testMode) => {
        if (active) setPaynowTestMode(testMode);
      })
      .catch((cause) => {
        if (active) {
          setTestModeError(
            cause instanceof Error ? cause.message : "Unable to check Paynow settings.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [open]);
  const selectedProduct = s.paymentProducts.find(
    (product) => product.id === productId && product.active,
  );
  const amount = selectedProduct?.amount ?? s.settings.annualFee;
  const canStartEcoCash =
    (paynowTestMode === true ||
      (paynowTestMode === false && isEcoCashPhoneNumber(me.phone))) &&
    isSavedPaymentEmail(me.email);
  const canStartInnbucks =
    paynowTestMode === false &&
    isEcoCashPhoneNumber(me.phone) &&
    isSavedPaymentEmail(me.email);
  const canStartCard = paynowTestMode !== null && isSavedPaymentEmail(me.email);
  const canStart =
    paymentMethod === "ecocash"
      ? canStartEcoCash
      : paymentMethod === "innbucks"
        ? canStartInnbucks
        : canStartCard;
  async function beginCheckout() {
    setStarting(true);
    setError("");
    setInstructions("");
    setInnbucksInfo(null);
    setPaymentId("");
    try {
      const checkout = await startPaynowPayment(
        selectedProduct?.id,
        paymentMethod,
        testScenario,
      );
      setPaymentId(checkout.paymentId);
      setInstructions(checkout.instructions);
      setInnbucksInfo(checkout.innbucksInfo);
      if (checkout.redirectUrl) {
        window.location.assign(checkout.redirectUrl);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to start the Paynow payment.");
    } finally {
      setStarting(false);
    }
  }
  async function checkPayment() {
    if (!paymentId) return;
    setChecking(true);
    setError("");
    try {
      const status = await refreshPaynowPaymentStatus(paymentId);
      if (status === "paid") {
        toast.success("Paynow confirmed the payment.");
        setPaymentId("");
        setInstructions("");
        onClose();
      } else {
        toast.message(`Payment status: ${status}.`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to verify the payment.");
    } finally {
      setChecking(false);
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Make Payment"
      description="Choose a secure Paynow payment method."
    >
      <div className="space-y-4">
        <Field label="Payment item">
          <select
            value={productId}
            onChange={(event) => setProductId(event.target.value)}
            className={inputClass}
            disabled={!!paymentId}
          >
            <option value="">Mandatory annual subscription</option>
            {s.paymentProducts
              .filter((product) => product.active)
              .map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Payment method">
          <select
            value={paymentMethod}
            onChange={(event) =>
              setPaymentMethod(event.target.value as "ecocash" | "innbucks" | "card")
            }
            className={inputClass}
            disabled={!!paymentId}
          >
            <option value="ecocash">EcoCash</option>
            <option value="innbucks" disabled={paynowTestMode === true}>
              Innbucks{paynowTestMode === true ? " (not available in test mode)" : ""}
            </option>
            <option value="card">Visa / Mastercard</option>
          </select>
        </Field>
        {paynowTestMode === true && (
          <div className="rounded-md border border-primary/30 bg-soft-green p-3 text-sm">
            <p className="font-semibold">Paynow test mode is enabled</p>
            {paymentMethod === "ecocash" ? (
              <Field label="Simulated EcoCash result">
                <select
                  value={testScenario}
                  onChange={(event) => setTestScenario(event.target.value as PaynowTestScenario)}
                  className={inputClass}
                  disabled={!!paymentId}
                >
                  {Object.entries(PAYNOW_TEST_SCENARIOS).map(([key, scenario]) => (
                    <option key={key} value={key}>
                      {scenario.label}
                    </option>
                  ))}
                </select>
              </Field>
            ) : paymentMethod === "card" ? (
              <p className="mt-1">
                Sign in to Paynow with the merchant account used to create this integration, then
                choose <strong>TESTING: Faked Success</strong>.
              </p>
            ) : (
              <p className="mt-1">
                Paynow does not document an Innbucks test scenario. Choose EcoCash or Visa /
                Mastercard to test.
              </p>
            )}
          </div>
        )}
        <div className="p-4 bg-secondary rounded-lg flex justify-between items-center">
          <div>
            <p className="text-xs text-muted-foreground">
              {selectedProduct ? "Additional payment item" : "Mandatory annual subscription"}
            </p>
            {selectedProduct?.description && (
              <p className="text-xs text-muted-foreground mt-1">{selectedProduct.description}</p>
            )}
            <p className="font-bold mt-1">{me.name}</p>
          </div>
          <p className="text-2xl font-bold text-primary">{money(amount)}</p>
        </div>
        {selectedProduct && (
          <p className="text-xs text-muted-foreground">
            This item is billed separately and does not replace the mandatory annual subscription.
          </p>
        )}
        <p className="text-sm">
          {paymentMethod === "ecocash"
            ? "Confirm the payment in the EcoCash USSD prompt on your phone."
            : paymentMethod === "innbucks"
              ? "Complete the payment through Innbucks using the authorization code or app link."
              : "You will be securely redirected to Paynow to complete Visa or Mastercard checkout."}{" "}
          The app records it after Paynow verifies the result.
        </p>
        {!canStart && paynowTestMode !== null && (
          <div className="rounded-md border border-amber-500/40 bg-amber-50 p-3 text-sm text-amber-950">
            {!isSavedPaymentEmail(me.email) ? (
              <p>
                Add a valid contact email in your{" "}
                <Link to="/app/profile" className="underline font-semibold">
                  profile
                </Link>{" "}
                before paying. Paynow requires it for EcoCash requests.
              </p>
            ) : paymentMethod === "ecocash" || paymentMethod === "innbucks" ? (
              <p>
                Your registered number must be an Econet EcoCash number (077, 078 or 079). Update
                your{" "}
                <Link to="/app/profile" className="underline font-semibold">
                  profile
                </Link>{" "}
                before paying.
              </p>
            ) : null}
          </div>
        )}
        {testModeError && (
          <p role="alert" className="text-sm text-destructive">
            Could not verify Paynow settings: {testModeError}
          </p>
        )}
        {instructions && (
          <div className="rounded-lg border border-primary/30 bg-soft-green p-4">
            <p className="font-semibold text-sm">
              {paymentMethod === "ecocash"
                ? "EcoCash payment request sent"
                : "Innbucks payment request sent"}
            </p>
            <p role="status" className="mt-2 text-sm">
              {instructions}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              {paynowTestMode === true
                ? `Test number: ${PAYNOW_TEST_SCENARIOS[testScenario].phone}`
                : `Registered number: ${me.phone}`}
            </p>
          </div>
        )}
        {innbucksInfo && (
          <div className="rounded-lg border border-primary/30 bg-soft-green p-4">
            <p className="font-semibold text-sm">Innbucks authorization</p>
            {innbucksInfo.authorizationcode && (
              <p className="mt-2 text-sm">
                Code: <strong>{innbucksInfo.authorizationcode}</strong>
              </p>
            )}
            {innbucksInfo.deep_link_url && (
              <a
                href={innbucksInfo.deep_link_url}
                className="mt-2 inline-block font-semibold text-primary underline"
              >
                Open Innbucks
              </a>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button
          variant="gold"
          className="w-full"
          disabled={starting || !!paymentId || amount <= 0 || !canStart}
          onClick={beginCheckout}
        >
          <CreditCard />
          {starting
            ? "Opening Paynow checkout…"
            : paymentMethod === "ecocash"
              ? "Pay with EcoCash"
              : paymentMethod === "innbucks"
                ? "Pay with Innbucks"
                : "Pay with Visa / Mastercard"}
        </Button>
        {paymentId && (
          <Button variant="outline" className="w-full" disabled={checking} onClick={checkPayment}>
            {checking ? "Checking with Paynow…" : "I approved the prompt — check payment"}
          </Button>
        )}
        {amount <= 0 && (
          <p className="text-xs text-destructive">Subscription fee is not configured.</p>
        )}
      </div>
    </Modal>
  );
}
export function SubscriptionPage() {
  const me = useCurrentMember();
  const s = useAppState();
  const [pay, setPay] = useState(false);
  const canPay = hasPaymentProfile(me.name, me.idNumber);
  const history = s.payments.filter(
    (p) =>
      p.memberId === me.id &&
      p.description.toLowerCase().includes("subscription") &&
      isVisibleInMemberPaymentHistory(p.status, p.date),
  );
  return (
    <MemberLayout title="Subscriptions">
      <div className="max-w-2xl mx-auto">
        <div className="membership-surface rounded-lg p-5 text-primary-foreground">
          <p className="text-sm font-semibold">Annual Subscription</p>
          <div className="flex justify-between items-center mt-2">
            <p className="text-3xl font-bold">{money(s.settings.annualFee)}</p>
            <span className="flex items-center gap-2">
              <CheckCircle2 size={20} />
              {me.subscription}
            </span>
          </div>
          <p className="text-xs mt-4 opacity-90">
            Payment Date:{" "}
            {history.find((p) => p.status === "Paid")
              ? fmtDate(history.find((p) => p.status === "Paid")!.date)
              : "No payment recorded"}
          </p>
          <p className="text-xs mt-1 opacity-90">Reference: {history[0]?.reference ?? "—"}</p>
        </div>
        <SectionTitle title="Subscription Period" />
        <div className="bg-secondary rounded-lg p-4 flex gap-3 items-center mb-5">
          <CalendarDays size={28} className="text-primary" />
          <div>
            <p className="font-bold">
              {s.settings.periodStart && s.settings.periodEnd
                ? `${fmtDate(s.settings.periodStart)} – ${fmtDate(s.settings.periodEnd)}`
                : "Period not configured"}
            </p>
            <p className="text-sm mt-1">Valid Until: {fmtDate(me.paidUntil)}</p>
          </div>
        </div>
        <div className="flex justify-between text-sm border-y py-3 mb-5">
          <span className="text-muted-foreground">Outstanding balance</span>
          <strong>{money(me.subscription === "Paid" ? 0 : s.settings.annualFee)}</strong>
        </div>
        <SectionTitle
          title="Payment History"
          action={
            <Button variant="link" size="sm" asChild>
              <Link to="/app/payments">
                View All <ChevronRight />
              </Link>
            </Button>
          }
        />
        <div className="space-y-3">
          {history.map((p) => (
            <div key={p.id} className="bg-background border rounded-lg p-4 flex items-center gap-3">
              <CheckCircle2 className="text-primary" size={25} />
              <div className="flex-1">
                <p className="font-semibold text-sm">{p.description}</p>
                <p className="text-xs mt-1">{money(p.amount)}</p>
                <p className="text-xs text-muted-foreground">{fmtDate(p.date)}</p>
              </div>
              <ReceiptButton payment={p} small />
            </div>
          ))}
        </div>
        {!canPay && (
          <p className="mt-4 text-sm text-muted-foreground">
            Add your full name and National ID No. to your{" "}
            <Link to="/app/profile" className="text-primary underline">
              profile
            </Link>{" "}
            before paying.
          </p>
        )}
        <Button
          variant="gold"
          className="w-full mt-5 h-12"
          disabled={!canPay}
          onClick={() => setPay(true)}
        >
          <CreditCard />
          Make Payment
        </Button>
      </div>
      <PaymentFlow open={pay} onClose={() => setPay(false)} />
    </MemberLayout>
  );
}
export function PaymentsPage({
  query,
  filter,
  setQuery,
  setFilter,
}: {
  query: string;
  filter: string;
  setQuery: (s: string) => void;
  setFilter: (s: string) => void;
}) {
  const s = useAppState();
  const me = useCurrentMember();
  const [detail, setDetail] = useState<Payment | null>(null);
  const [pay, setPay] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const canPay = hasPaymentProfile(me.name, me.idNumber);
  useEffect(() => {
    const paymentId = new URLSearchParams(window.location.search).get("payment");
    if (!paymentId) return;
    setCheckingPayment(true);
    void refreshPaynowPaymentStatus(paymentId)
      .then((status) => {
        toast.message(
          status === "paid" ? "Paynow confirmed the payment." : `Payment status: ${status}.`,
        );
        window.history.replaceState({}, "", window.location.pathname);
      })
      .catch((cause: unknown) =>
        toast.error(cause instanceof Error ? cause.message : "Unable to verify payment."),
      )
      .finally(() => setCheckingPayment(false));
  }, []);
  const all = s.payments.filter(
    (p) => p.memberId === me.id && isVisibleInMemberPaymentHistory(p.status, p.date),
  );
  const rows = all.filter(
    (p) =>
      (filter === "All" || p.status === filter) &&
      `${p.description} ${p.reference}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <MemberLayout title="Payments">
      <div className="max-w-3xl mx-auto">
        <div className="flex justify-between items-center gap-3 mb-5">
          <div>
            <h1 className="text-xl font-bold">Payment History</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Your subscriptions and Council payments
            </p>
          </div>
          <Button variant="gold" disabled={!canPay} onClick={() => setPay(true)}>
            <CreditCard />
            Pay
          </Button>
        </div>
        {!canPay && (
          <p className="mb-4 text-sm text-muted-foreground">
            Add your full name and National ID No. to your{" "}
            <Link to="/app/profile" className="text-primary underline">
              profile
            </Link>{" "}
            before paying.
          </p>
        )}
        {checkingPayment && (
          <p role="status" className="mb-3 text-sm text-muted-foreground">
            Checking the Paynow transaction…
          </p>
        )}
        <SearchBox value={query} onChange={setQuery} placeholder="Search transactions…" />
        <div className="my-4">
          <FilterBar
            value={filter}
            options={["All", "Paid", "Pending", "Failed"]}
            onChange={setFilter}
          />
        </div>
        <div className="bg-background border rounded-lg overflow-hidden">
          {rows.map((p) => (
            <div
              key={p.id}
              className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-start gap-3 border-b p-4 last:border-0"
            >
              <span className="mt-0.5 flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-primary">
                <CreditCard size={20} />
              </span>
              <Button
                variant="ghost"
                className="h-auto min-w-0 p-0 justify-start text-left whitespace-normal"
                onClick={() => setDetail(p)}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{p.description}</p>
                  <p className="mt-1 text-xs text-muted-foreground whitespace-nowrap">
                    {p.reference}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Status value={p.status} />
                    <span className="text-xs font-semibold text-foreground">{money(p.amount)}</span>
                    <span className="text-[11px] text-muted-foreground">{fmtDate(p.date)}</span>
                  </div>
                </div>
              </Button>
              <div className="flex shrink-0 items-center justify-end">
                {p.status === "Pending" && p.provider === "paynow" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        const status = await refreshPaynowPaymentStatus(p.id);
                        toast.message(`Paynow status: ${status}`);
                      } catch (cause) {
                        toast.error(
                          cause instanceof Error ? cause.message : "Unable to check payment.",
                        );
                      }
                    }}
                  >
                    Check
                  </Button>
                )}
                {p.status === "Paid" && <ReceiptButton payment={p} small />}
              </div>
            </div>
          ))}
          {!rows.length && <Empty />}
        </div>
        <p className="text-xs text-muted-foreground mt-4">{rows.length} transactions · USD</p>
      </div>
      <Modal open={!!detail} onClose={() => setDetail(null)} title="Transaction Details">
        {detail && (
          <>
            <Status value={detail.status} />
            <p className="text-3xl font-bold text-primary">{money(detail.amount)}</p>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                ["Description", detail.description],
                ["Reference", detail.reference],
                ["Date", fmtLong(detail.date)],
                ["Method", detail.method],
                ["Member", detail.memberName],
              ].map(([k, v]) => (
                <div key={k} className="col-span-2 flex justify-between gap-5 border-b py-2">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="font-medium text-right">{v}</dd>
                </div>
              ))}
            </dl>
            {detail.status === "Paid" && <ReceiptButton payment={detail} />}
          </>
        )}
      </Modal>
      <PaymentFlow open={pay} onClose={() => setPay(false)} />
    </MemberLayout>
  );
}
