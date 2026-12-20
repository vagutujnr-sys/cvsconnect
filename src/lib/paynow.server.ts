import { createHash, randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Paynow, Payment } from "paynow";
import {
  hasPaymentProfile,
  isEcoCashPhoneNumber,
  isSavedPaymentEmail,
  PAYNOW_TEST_SCENARIOS,
  type PaynowTestScenario,
} from "./member-payment";

interface PaynowInitResponse {
  success: boolean;
  error?: string;
  pollUrl?: string;
  instructions?: string;
  redirectUrl?: string;
  paynowReference?: string;
  status?: string;
  isInnbucks?: boolean;
  innbucks_info?: Array<{
    authorizationcode?: string;
    deep_link_url?: string;
    qr_code?: string;
    expires_at?: string;
  }>;
}

interface PaynowStatusResponse {
  status?: string;
  amount?: string;
  paynowReference?: string;
  reference?: string;
  error?: string;
}

type PaynowStatus = "pending" | "paid" | "failed" | "cancelled" | "expired";
type PaynowEnvironment = {
  PAYNOW_INTEGRATION_ID?: string;
  PAYNOW_INTEGRATION_KEY?: string;
  PAYNOW_RETURN_URL?: string;
  PAYNOW_RESULT_URL?: string;
  PAYNOW_AUTH_EMAIL?: string;
  PAYNOW_TEST_MODE?: string;
  APP_BASE_URL?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

function getEnvironment(): PaynowEnvironment {
  return process.env as PaynowEnvironment;
}

function getServiceClient() {
  const env = getEnvironment();
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Server payment processing is not configured.");
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getPaynowSettings() {
  const env = getEnvironment();
  const baseUrl = env.APP_BASE_URL?.replace(/\/$/, "");
  const returnUrl = env.PAYNOW_RETURN_URL ?? (baseUrl ? `${baseUrl}/app/payments` : undefined);
  const resultUrl = env.PAYNOW_RESULT_URL ?? (baseUrl ? `${baseUrl}/api/paynow-result` : undefined);
  if (!env.PAYNOW_INTEGRATION_ID || !env.PAYNOW_INTEGRATION_KEY || !returnUrl || !resultUrl) {
    throw new Error("Paynow is not configured. Contact the Registrar.");
  }
  const testMode = env.PAYNOW_TEST_MODE?.trim().toLowerCase() === "true";
  const authEmail = env.PAYNOW_AUTH_EMAIL?.trim() ?? "";
  if (authEmail && !isSavedPaymentEmail(authEmail)) {
    throw new Error("PAYNOW_AUTH_EMAIL must be a valid merchant account email address.");
  }
  if (testMode && !authEmail) {
    throw new Error(
      "Set PAYNOW_AUTH_EMAIL to the Paynow merchant account email before enabling test mode.",
    );
  }
  return {
    integrationId: env.PAYNOW_INTEGRATION_ID,
    integrationKey: env.PAYNOW_INTEGRATION_KEY,
    authEmail: authEmail || null,
    returnUrl,
    resultUrl,
    testMode,
  };
}

function signValues(values: string[], key: string) {
  return createHash("sha512")
    .update(`${values.join("")}${key.toLowerCase()}`)
    .digest("hex")
    .toUpperCase();
}

function verifiedResponse(body: URLSearchParams, integrationKey: string) {
  const hash = body.get("hash");
  if (!hash) throw new Error("Paynow returned an unsigned response.");
  const values = [...body.entries()]
    .filter(([name]) => name.toLowerCase() !== "hash")
    .map(([, value]) => value);
  const expected = signValues(values, integrationKey);
  const actualBytes = Buffer.from(hash.toUpperCase());
  const expectedBytes = Buffer.from(expected);
  if (actualBytes.length !== expectedBytes.length || !timingSafeEqual(actualBytes, expectedBytes)) {
    throw new Error("Paynow response signature could not be verified.");
  }
  return body;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  let mismatch = a.length ^ b.length;
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    mismatch |= (a[index] ?? 0) ^ (b[index] ?? 0);
  }
  return mismatch === 0;
}

async function authenticatedMember(client: SupabaseClient, accessToken: string) {
  const { data: userData, error: authError } = await client.auth.getUser(accessToken);
  if (authError || !userData.user) throw new Error("Sign in again before making a payment.");
  const { data: member, error } = await client
    .from("members")
    .select("id,full_name,national_id,paid_until,phone,email")
    .eq("auth_user_id", userData.user.id)
    .single();
  if (error || !member) throw new Error("The signed-in account is not linked to a member record.");
  return member;
}

async function submitPaynow(
  fields: Record<string, string>,
  integrationKey: string,
  method: "ecocash" | "innbucks" | "card",
) {
  const paynow = new Paynow(fields.id, integrationKey, fields.resulturl, fields.returnurl);
  const amount = Number(fields.amount);
  const payment = new Payment(fields.reference, fields.authemail);
  payment.add(fields.additionalinfo, amount);
  let response: PaynowInitResponse | undefined;
  try {
    if (method === "card") {
      response = await paynow.send(payment);
    } else {
      response = await paynow.sendMobile(payment, fields.phone, method);
    }
  } catch (cause) {
    throw new Error(
      cause instanceof Error
        ? `Paynow could not start this payment: ${cause.message}`
        : "Paynow could not start this payment.",
    );
  }
  if (!response) {
    throw new Error("Paynow returned no signed payment response.");
  }
  if (!response.success) {
    throw new Error(response.error || "Paynow could not start this payment.");
  }
  if (!response.pollUrl) {
    throw new Error("Paynow did not return a payment polling reference.");
  }
  if (method === "card" && !response.redirectUrl) {
    throw new Error("Paynow did not return a Visa/Mastercard checkout link.");
  }
  if (method !== "card" && !response.instructions && !response.isInnbucks) {
    throw new Error("Paynow did not return mobile payment instructions.");
  }
  return {
    instructions: String(response.instructions ?? ""),
    redirectUrl: response.redirectUrl ? String(response.redirectUrl) : null,
    innbucksInfo: response.innbucks_info?.[0] ?? null,
    pollUrl: String(response.pollUrl),
    providerReference:
      typeof response.paynowReference === "string" ? response.paynowReference : null,
  };
}

function ecocashPhone(phone: string | null) {
  const digits = phone?.replace(/\D/g, "") ?? "";
  const local = digits.startsWith("263") ? `0${digits.slice(3)}` : digits;
  if (!isEcoCashPhoneNumber(phone)) {
    throw new Error(
      "Your registered phone must be an Econet EcoCash number. Update it in your profile before paying.",
    );
  }
  return local;
}

function validPaymentEmail(email: string | null) {
  const value = email?.trim() ?? "";
  if (!isSavedPaymentEmail(value)) {
    throw new Error("Add a valid contact email to your profile before starting a Paynow payment.");
  }
  return value;
}

function nextBillingPeriod(paidUntil: string | null) {
  const today = new Date();
  const todayStart = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()),
  );
  const paidThrough = paidUntil ? new Date(`${paidUntil}T00:00:00Z`) : null;
  const start =
    paidThrough && paidThrough >= todayStart
      ? new Date(paidThrough.getTime() + 86_400_000)
      : new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  const end = new Date(Date.UTC(start.getUTCFullYear() + 1, 0, 0));
  const date = (value: Date) => value.toISOString().slice(0, 10);
  return { start: date(start), end: date(end) };
}

export async function initiatePayment(
  accessToken: string,
  productId?: string,
  method: "ecocash" | "innbucks" | "card" = "ecocash",
  testScenario: PaynowTestScenario = "success",
) {
  const client = getServiceClient();
  const member = await authenticatedMember(client, accessToken);
  if (!hasPaymentProfile(member.full_name, member.national_id)) {
    throw new Error("Complete your profile with your full name and National ID No. before paying.");
  }
  const config = getPaynowSettings();
  let amount: number;
  let description: string;
  let purpose: "annual_subscription" | "other";
  let period: { start: string; end: string } | null = null;
  if (productId) {
    const { data: product, error: productError } = await client
      .from("payment_products")
      .select("name,description,amount,active")
      .eq("id", productId)
      .single();
    if (productError || !product || !product.active) {
      throw new Error("This payment item is no longer available.");
    }
    amount = Number(product.amount);
    description = product.description ? `${product.name}: ${product.description}` : product.name;
    purpose = "other";
  } else {
    const { data: settings, error: settingsError } = await client
      .from("app_settings")
      .select("annual_fee")
      .eq("id", true)
      .single();
    if (settingsError || !settings) throw new Error("Subscription fees are not configured.");
    amount = Number(settings.annual_fee);
    purpose = "annual_subscription";
    const annualPeriod = nextBillingPeriod(member.paid_until);
    period = annualPeriod;
    description = `Annual subscription ${annualPeriod.start.slice(0, 4)}–${annualPeriod.end.slice(0, 4)}`;
  }
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("The payment amount is invalid.");
  const email = validPaymentEmail(member.email);
  const phone =
    method === "card"
      ? ""
      : config.testMode && method === "ecocash"
        ? PAYNOW_TEST_SCENARIOS[testScenario].phone
        : ecocashPhone(member.phone);

  const reference = `CVSZ-${Date.now()}-${randomBytes(4).toString("hex").toUpperCase()}`;
  const { data: payment, error: paymentError } = await client
    .from("payments")
    .insert({
      member_id: member.id,
      purpose,
      description,
      amount,
      currency: "USD",
      reference,
      provider: "paynow",
      method:
        method === "ecocash" ? "EcoCash" : method === "innbucks" ? "Innbucks" : "Visa/Mastercard",
      status: "pending",
      billing_period_start: period?.start ?? null,
      billing_period_end: period?.end ?? null,
      product_id: productId ?? null,
    })
    .select("id")
    .single();
  if (paymentError || !payment) throw new Error("Unable to create the payment record.");

  try {
    const fields = {
      resulturl: config.resultUrl,
      returnurl: `${config.returnUrl}${config.returnUrl.includes("?") ? "&" : "?"}payment=${payment.id}`,
      reference,
      amount: amount.toFixed(2),
      id: config.integrationId,
      additionalinfo: `CVSZ ${description} for ${member.full_name}`,
      authemail: config.authEmail ?? email,
      phone,
      method: "ecocash",
      status: "Message",
    };
    const checkout = await submitPaynow(fields, config.integrationKey, method);
    const { error: attemptError } = await client.from("payment_provider_attempts").insert({
      payment_id: payment.id,
      provider: "paynow",
      provider_reference: checkout.providerReference,
      poll_url: checkout.pollUrl,
      provider_status: "Message",
    });
    if (attemptError) throw new Error("Unable to save the Paynow checkout reference.");
    return {
      paymentId: payment.id,
      instructions: checkout.instructions,
      redirectUrl: checkout.redirectUrl,
      innbucksInfo: checkout.innbucksInfo,
      method,
    };
  } catch (error) {
    await client.from("payments").update({ status: "failed" }).eq("id", payment.id);
    throw error;
  }
}

export async function getPaynowTestMode(accessToken: string) {
  const client = getServiceClient();
  await authenticatedMember(client, accessToken);
  return getPaynowSettings().testMode;
}

function normalizePaynowStatus(value: string | null): PaynowStatus {
  switch (value?.toLowerCase()) {
    case "paid":
    case "awaiting delivery":
      return "paid";
    case "cancelled":
      return "cancelled";
    case "refunded":
      return "failed";
    case "expired":
      return "expired";
    case "created":
    case "sent":
    case "pending":
    case "awaiting payment":
    case "delivered":
      return "pending";
    default:
      return "failed";
  }
}

export async function handlePaynowResult(body: URLSearchParams) {
  const config = getPaynowSettings();
  verifiedResponse(body, config.integrationKey);
  const integrationId = body.get("id");
  if (integrationId && integrationId !== config.integrationId) {
    throw new Error("Paynow integration ID does not match.");
  }

  const reference = body.get("reference");
  const amount = Number(body.get("amount"));
  if (!reference || !Number.isFinite(amount)) {
    throw new Error("Paynow result is missing the payment reference or amount.");
  }

  const client = getServiceClient();
  const { data: payment, error: paymentError } = await client
    .from("payments")
    .select("id,reference,amount,provider")
    .eq("reference", reference)
    .single();
  if (paymentError || !payment || payment.provider !== "paynow") {
    throw new Error("Paynow result does not match a payment.");
  }
  if (Number(payment.amount) !== amount) {
    throw new Error("Paynow result amount does not match the payment.");
  }

  const status = normalizePaynowStatus(body.get("status"));
  const { error } = await client.rpc("apply_paynow_payment_status", {
    p_reference: reference,
    p_amount: amount,
    p_provider_reference: body.get("paynowreference") ?? "",
    p_status: status,
  });
  if (error) {
    console.error("Unable to save verified Paynow callback status.", {
      paymentReference: reference,
      status,
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    throw new Error("Unable to save the verified Paynow result.");
  }
  if (status === "paid") {
    const { sendPaymentReceiptEmail } = await import("./email.server");
    try {
      await sendPaymentReceiptEmail(payment.id);
    } catch (cause) {
      console.error("Payment confirmation email failed.", {
        paymentId: payment.id,
        message: cause instanceof Error ? cause.message : "Email delivery failed.",
      });
    }
  }
}

export async function refreshPayment(accessToken: string, paymentId: string) {
  const client = getServiceClient();
  const config = getPaynowSettings();
  const member = await authenticatedMember(client, accessToken);
  const { data: payment, error: paymentError } = await client
    .from("payments")
    .select("id,member_id,reference,amount,status")
    .eq("id", paymentId)
    .eq("member_id", member.id)
    .single();
  if (paymentError || !payment) throw new Error("This payment is unavailable.");
  if (payment.status !== "pending") return { status: payment.status };

  const { data: attempt, error: attemptError } = await client
    .from("payment_provider_attempts")
    .select("poll_url,provider_reference")
    .eq("payment_id", payment.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  if (attemptError || !attempt?.poll_url)
    throw new Error("Paynow checkout details are unavailable.");

  const paynow = new Paynow(
    config.integrationId,
    config.integrationKey,
    config.resultUrl,
    config.returnUrl,
  );
  let polled: PaynowStatusResponse | undefined;
  try {
    polled = await paynow.pollTransaction(attempt.poll_url);
  } catch (cause) {
    throw new Error(
      cause instanceof Error
        ? `Unable to check payment status with Paynow: ${cause.message}`
        : "Unable to check payment status with Paynow.",
    );
  }
  if (!polled) throw new Error("Paynow returned an unsigned or invalid status response.");
  if (polled.error) throw new Error(polled.error);
  const status = normalizePaynowStatus(polled.status ?? null);
  if (typeof polled.amount === "string" && polled.amount.trim()) {
    const responseAmount = Number(polled.amount);
    if (responseAmount !== Number(payment.amount))
      throw new Error("Paynow returned an unexpected payment amount.");
  }

  const providerReference = polled.paynowReference || attempt.provider_reference || "";
  const { error } = await client.rpc("apply_paynow_payment_status", {
    p_reference: payment.reference,
    p_amount: payment.amount,
    p_provider_reference: providerReference,
    p_status: status,
  });
  if (error) {
    console.error("Unable to save verified Paynow polling status.", {
      paymentId: payment.id,
      status,
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    throw new Error(
      `The verified Paynow status could not be saved (${error.code || "database error"}): ${error.message}`,
    );
  }
  if (status === "paid") {
    const { sendPaymentReceiptEmail } = await import("./email.server");
    try {
      await sendPaymentReceiptEmail(payment.id);
    } catch (cause) {
      console.error("Payment confirmation email failed.", {
        paymentId: payment.id,
        message: cause instanceof Error ? cause.message : "Email delivery failed.",
      });
    }
  }
  return { status };
}
