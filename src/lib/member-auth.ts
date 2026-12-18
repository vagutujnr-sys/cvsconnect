import { getSupabaseClient, legacyMemberLoginEmail, memberLoginEmail } from "@/lib/supabase";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { isSavedPaymentEmail } from "@/lib/member-payment";
import { refreshStore } from "@/lib/app-store";

const resetPinSchema = z.object({
  phone: z.string().min(7),
  pin: z.string().regex(/^\d{6}$/),
  challengeId: z.string().uuid(),
});
const createAuthUserSchema = z.object({
  phone: z.string().min(7),
  pin: z.string().regex(/^\d{6}$/),
  challengeId: z.string().uuid(),
  fullName: z.string().max(200).optional(),
  contactEmail: z.string().email().optional(),
});
const requestEmailOtpSchema = z.object({
  phone: z.string().min(7),
  contactEmail: z.string().email().optional(),
});
const verifyEmailOtpSchema = z.object({
  phone: z.string().min(7),
  challengeId: z.string().uuid(),
  code: z.string().regex(/^\d{6}$/),
});

export interface NewMemberRegistration {
  fullName: string;
  contactEmail: string;
  province: string;
  registrationCategory: string;
}

async function tryMemberSignIn(phone: string, pin: string) {
  const supabase = getSupabaseClient();
  for (const email of [memberLoginEmail(phone), legacyMemberLoginEmail(phone)]) {
    const { error } = await supabase.auth.signInWithPassword({ email, password: pin });
    if (!error) return true;
    if (error.message !== "Invalid login credentials") throw new Error(error.message);
  }
  return false;
}

export const requestMemberEmailOtp = createServerFn({ method: "POST" })
  .validator(requestEmailOtpSchema)
  .handler(async ({ data }) => {
    const { issueMemberEmailOtp } = await import("./member-auth.server");
    return issueMemberEmailOtp(data.phone, data.contactEmail);
  });

export const verifyMemberEmailOtp = createServerFn({ method: "POST" })
  .validator(verifyEmailOtpSchema)
  .handler(async ({ data }) => {
    const { verifyMemberEmailOtp: verifyOnServer } = await import("./member-auth.server");
    return verifyOnServer(data.phone, data.challengeId, data.code);
  });

export const resetMemberPin = createServerFn({ method: "POST" })
  .validator(resetPinSchema)
  .handler(async ({ data }) => {
    const { resetMemberPinForPhone } = await import("./member-auth.server");
    await resetMemberPinForPhone(data.phone, data.pin, data.challengeId);
  });

const createMemberAuthUser = createServerFn({ method: "POST" })
  .validator(createAuthUserSchema)
  .handler(async ({ data }) => {
    const { createMemberAuthUser: createWithAdminApi } = await import("./member-auth.server");
    await createWithAdminApi(
      data.phone,
      data.pin,
      data.challengeId,
      data.fullName,
      data.contactEmail,
    );
  });

export async function getMemberLoginStatus(phone: string) {
  const { data, error } = await getSupabaseClient().rpc("get_member_login_status", {
    p_phone: phone,
  });
  if (error) throw error;

  const status = data?.[0] as { member_found: boolean; account_linked: boolean } | undefined;
  if (!status?.member_found) return { found: false, linked: false };
  return { found: true, linked: status.account_linked };
}

export async function getActiveRegistrationCategories() {
  const { data, error } = await getSupabaseClient()
    .from("registration_categories")
    .select("name")
    .eq("active", true)
    .order("position");
  if (error) throw error;
  return data.map((category) => category.name);
}

export async function createMemberAccount(
  phone: string,
  pin: string,
  challengeId: string,
  registration?: NewMemberRegistration,
) {
  if (!/^\d{6}$/.test(pin)) throw new Error("PIN must contain exactly 6 digits.");
  if (registration && !isSavedPaymentEmail(registration.contactEmail)) {
    throw new Error("Enter a valid contact email address.");
  }
  const supabase = getSupabaseClient();
  await createMemberAuthUser({
    data: {
      phone,
      pin,
      challengeId,
      ...(registration ? { fullName: registration.fullName } : {}),
      ...(registration ? { contactEmail: registration.contactEmail } : {}),
    },
  });
  if (!(await tryMemberSignIn(phone, pin))) {
    throw new Error("Unable to sign in to the new member account.");
  }

  if (registration) {
    const { data, error } = await supabase.rpc("register_member_account", {
      p_phone: phone,
      p_full_name: registration.fullName,
      p_email: registration.contactEmail.trim(),
      p_province: registration.province,
      p_registration_category: registration.registrationCategory,
    });
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Unable to generate your CVSZ registration number.");
    await refreshStore();
    return data;
  }

  const { error } = await supabase.rpc("claim_member_account", { p_phone: phone });
  if (error) {
    await supabase.auth.signOut();
    throw new Error(error.message);
  }
  await refreshStore();
  return null;
}

export async function signInMember(phone: string, pin: string) {
  if (!/^\d{6}$/.test(pin)) throw new Error("PIN must contain exactly 6 digits.");
  if (!(await tryMemberSignIn(phone, pin))) throw new Error("Invalid login credentials");
  await refreshStore();
}

export async function updateMemberPin(pin: string) {
  const { error } = await getSupabaseClient().auth.updateUser({ password: pin });
  if (error) throw error;
}

export async function signOutMember() {
  const { error } = await getSupabaseClient().auth.signOut();
  if (error) throw error;
}
