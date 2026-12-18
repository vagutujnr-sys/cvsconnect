import { createHmac, randomInt, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { isSavedPaymentEmail } from "./member-payment";
import { memberLoginEmail } from "./supabase";

function getServiceClient() {
  const url = process.env["SUPABASE_URL"];
  const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !serviceRoleKey) {
    throw new Error("Server-side member account processing is not configured.");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function phoneDigits(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) throw new Error("Enter a valid mobile number.");
  return digits;
}

function hashEmailOtp(challengeId: string, code: string) {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Server-side member account processing is not configured.");
  return createHmac("sha256", secret).update(`${challengeId}:${code}`).digest("hex");
}

function maskEmail(email: string) {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 1)}***@${domain}`;
}

export async function issueMemberEmailOtp(phone: string, registrationEmail?: string) {
  const supabase = getServiceClient();
  const digits = phoneDigits(phone);
  const { data: contact, error: contactError } = await supabase.rpc("get_member_email_for_otp", {
    p_phone: digits,
  });
  if (contactError) throw new Error("Unable to find the email address for verification.");

  const member = contact?.[0] as
    { member_found: boolean; contact_email: string | null } | undefined;
  let email: string;
  if (member?.member_found) {
    email = member.contact_email?.trim() ?? "";
    if (!isSavedPaymentEmail(email)) {
      throw new Error("There is no valid contact email on file. Contact the Council to update it.");
    }
  } else {
    email = registrationEmail?.trim() ?? "";
    if (!isSavedPaymentEmail(email)) {
      throw new Error("Enter a valid contact email address to receive your verification code.");
    }
  }
  email = email.toLowerCase();

  const cutoff = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const [phoneRequests, emailRequests, latestRequest] = await Promise.all([
    supabase
      .from("member_email_otp_challenges")
      .select("id", { count: "exact", head: true })
      .eq("phone_digits", digits)
      .gte("created_at", cutoff),
    supabase
      .from("member_email_otp_challenges")
      .select("id", { count: "exact", head: true })
      .eq("email", email)
      .gte("created_at", cutoff),
    supabase
      .from("member_email_otp_challenges")
      .select("created_at")
      .eq("phone_digits", digits)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (phoneRequests.error || emailRequests.error || latestRequest.error) {
    throw new Error("Email verification is not configured. Contact the Council.");
  }
  const lastSentAt = latestRequest.data?.created_at ? Date.parse(latestRequest.data.created_at) : 0;
  if (lastSentAt && Date.now() - lastSentAt < 60_000) {
    throw new Error("Wait one minute before requesting another verification code.");
  }
  if ((phoneRequests.count ?? 0) >= 3 || (emailRequests.count ?? 0) >= 3) {
    throw new Error("Too many verification emails were requested. Try again in 15 minutes.");
  }

  const now = new Date();
  const challengeId = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { error: invalidateError } = await supabase
    .from("member_email_otp_challenges")
    .update({ consumed_at: now.toISOString() })
    .eq("phone_digits", digits)
    .is("consumed_at", null);
  if (invalidateError) throw new Error("Unable to start email verification.");

  const { error: insertError } = await supabase.from("member_email_otp_challenges").insert({
    id: challengeId,
    phone_digits: digits,
    email,
    code_hash: hashEmailOtp(challengeId, code),
    delivery_status: "processing",
    expires_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
  });
  if (insertError) throw new Error("Unable to start email verification.");

  try {
    const { sendMemberEmailOtp } = await import("./email.server");
    await sendMemberEmailOtp(email, code);
    const { error: sentError } = await supabase
      .from("member_email_otp_challenges")
      .update({ delivery_status: "sent" })
      .eq("id", challengeId);
    if (sentError)
      throw new Error("The verification email was accepted, but its status could not be saved.");
  } catch (cause) {
    const message =
      cause instanceof Error ? cause.message : "Unable to send the verification email.";
    await supabase
      .from("member_email_otp_challenges")
      .update({ delivery_status: "failed", consumed_at: new Date().toISOString() })
      .eq("id", challengeId);
    throw new Error(message);
  }

  return {
    challengeId,
    emailHint: maskEmail(email),
    expiresInSeconds: 600,
    resendAfterSeconds: 60,
  };
}

export async function verifyMemberEmailOtp(phone: string, challengeId: string, code: string) {
  if (!/^\d{6}$/.test(code)) throw new Error("Enter the six-digit code from your email.");
  const supabase = getServiceClient();
  const { data, error } = await supabase.rpc("verify_member_email_otp", {
    p_challenge_id: challengeId,
    p_phone_digits: phoneDigits(phone),
    p_code_hash: hashEmailOtp(challengeId, code),
  });
  if (error) {
    const detail =
      typeof error.message === "string" && error.message.trim()
        ? error.message
        : "The Supabase OTP verification function returned an unknown error.";
    throw new Error(detail);
  }
  if (data !== true) {
    const { data: challenges } = await supabase
      .from("member_email_otp_challenges")
      .select("expires_at,consumed_at,attempt_count")
      .eq("id", challengeId)
      .eq("phone_digits", phoneDigits(phone))
      .limit(1);
    const challenge = Array.isArray(challenges) ? challenges[0] : undefined;
    if (challenge?.consumed_at) {
      throw new Error(
        "This verification code has already been used or expired. Request a new code.",
      );
    }
    if (challenge?.expires_at && Date.parse(challenge.expires_at) <= Date.now()) {
      throw new Error("This verification code has expired. Request a new code.");
    }
    if ((challenge?.attempt_count ?? 0) >= 5) {
      throw new Error("Too many incorrect attempts. Request a new code.");
    }
    throw new Error("That code is incorrect. Check the email and try again.");
  }
  return { verified: true };
}

async function claimVerifiedEmailOtp(
  supabase: ReturnType<typeof getServiceClient>,
  phone: string,
  challengeId: string,
  expectedEmail?: string,
) {
  const { data, error } = await supabase.rpc("claim_member_email_otp", {
    p_challenge_id: challengeId,
    p_phone_digits: phoneDigits(phone),
    p_email: expectedEmail?.trim().toLowerCase() ?? null,
  });
  if (error) throw new Error("Email verification is not available. Contact the Council.");
  if (data !== true) throw new Error("Verify your current email code before continuing.");
}

export async function createMemberAuthUser(
  phone: string,
  pin: string,
  challengeId: string,
  fullName?: string,
  expectedEmail?: string,
) {
  if (!/^\d{6}$/.test(pin)) throw new Error("PIN must contain exactly 6 digits.");
  const supabase = getServiceClient();
  await claimVerifiedEmailOtp(supabase, phone, challengeId, expectedEmail);
  const email = memberLoginEmail(phone);
  const { error } = await supabase.auth.admin.createUser({
    email,
    password: pin,
    email_confirm: true,
    ...(fullName ? { user_metadata: { full_name: fullName } } : {}),
  });
  if (!error) return;
  if (error.code !== "email_exists") throw new Error(error.message);

  const { data, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });
  if (listError) throw new Error(listError.message);
  const existingUser = data.users.find((user) => user.email?.toLowerCase() === email);
  if (!existingUser) throw new Error(error.message);

  const { error: updateError } = await supabase.auth.admin.updateUserById(existingUser.id, {
    password: pin,
    email_confirm: true,
    ...(fullName ? { user_metadata: { full_name: fullName } } : {}),
  });
  if (updateError) throw new Error(updateError.message);
}

export async function resetMemberPinForPhone(phone: string, pin: string, challengeId: string) {
  if (!/^\d{6}$/.test(pin)) throw new Error("PIN must contain exactly 6 digits.");
  const supabase = getServiceClient();
  const digits = phone.replace(/\D/g, "");
  const { data: members, error } = await supabase
    .from("members")
    .select("auth_user_id,phone")
    .not("auth_user_id", "is", null);
  if (error) throw new Error("Unable to find the member account.");

  const member = members.find((row) => row.phone?.replace(/\D/g, "") === digits);
  if (!member?.auth_user_id) {
    throw new Error("No linked account matches this mobile number.");
  }

  await claimVerifiedEmailOtp(supabase, phone, challengeId);
  const { error: updateError } = await supabase.auth.admin.updateUserById(member.auth_user_id, {
    password: pin,
  });
  if (updateError) throw new Error(updateError.message);
}
