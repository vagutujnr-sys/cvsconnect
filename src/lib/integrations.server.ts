import { createClient } from "@supabase/supabase-js";

export type IntegrationEnvironment = {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  APP_BASE_URL?: string;
  PAYNOW_INTEGRATION_ID?: string;
  PAYNOW_INTEGRATION_KEY?: string;
  PAYNOW_RETURN_URL?: string;
  PAYNOW_RESULT_URL?: string;
  SMSPOP_API_TOKEN?: string;
  SMSPOP_SENDER_ID?: string;
  EMAILER_API_URL?: string;
  EMAILER_API_TOKEN?: string;
};

export type IntegrationStatus = {
  paynow: { configured: boolean; missing: string[] };
  sms: { configured: boolean; missing: string[] };
  email: { configured: boolean; missing: string[] };
};

export function getIntegrationStatus(env: IntegrationEnvironment): IntegrationStatus {
  const paynowMissing: string[] = [];
  if (!env.PAYNOW_INTEGRATION_ID) paynowMissing.push("PAYNOW_INTEGRATION_ID");
  if (!env.PAYNOW_INTEGRATION_KEY) paynowMissing.push("PAYNOW_INTEGRATION_KEY");
  if (!(env.PAYNOW_RETURN_URL || env.APP_BASE_URL))
    paynowMissing.push("APP_BASE_URL or PAYNOW_RETURN_URL");
  if (!(env.PAYNOW_RESULT_URL || env.APP_BASE_URL))
    paynowMissing.push("APP_BASE_URL or PAYNOW_RESULT_URL");

  const smsMissing: string[] = [];
  if (!env.SMSPOP_API_TOKEN) smsMissing.push("SMSPOP_API_TOKEN");
  if (!env.SMSPOP_SENDER_ID) smsMissing.push("SMSPOP_SENDER_ID");

  const emailMissing: string[] = [];
  if (!env.EMAILER_API_TOKEN) emailMissing.push("EMAILER_API_TOKEN");

  return {
    paynow: { configured: paynowMissing.length === 0, missing: paynowMissing },
    sms: { configured: smsMissing.length === 0, missing: smsMissing },
    email: { configured: emailMissing.length === 0, missing: emailMissing },
  };
}

export async function getStaffIntegrationStatus(accessToken: string) {
  const url = process.env["SUPABASE_URL"];
  const serviceRoleKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !serviceRoleKey) {
    throw new Error("Server integration status is not configured.");
  }
  const client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await client.auth.getUser(accessToken);
  if (authError || !userData.user) throw new Error("Sign in again to check integration settings.");
  const { data: profile, error: profileError } = await client
    .from("user_profiles")
    .select("role")
    .eq("id", userData.user.id)
    .single();
  if (
    profileError ||
    !profile ||
    !["registrar", "finance", "moderator", "admin", "super_admin"].includes(profile.role)
  ) {
    throw new Error("Only Council staff may view integration settings.");
  }
  return getIntegrationStatus(process.env);
}
