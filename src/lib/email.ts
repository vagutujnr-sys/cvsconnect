import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { getSupabaseClient } from "@/lib/supabase";

const tokenSchema = z.object({ accessToken: z.string().min(1) });
const campaignSchema = tokenSchema.extend({
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(1).max(20000),
  category: z.enum(["council", "payments", "community", "practices"]),
  recipients: z.enum([
    "all_members",
    "active_members",
    "outstanding_subscriptions",
    "selected_members",
  ]),
  memberIds: z.array(z.string().uuid()).max(2000),
  sendSms: z.boolean().optional(),
});

export function shouldSendSmsWithEmail(category: string) {
  return category === "Payment Notifications" || category === "Welcome Messages";
}

export const sendEmailCampaign = createServerFn({ method: "POST" })
  .validator(campaignSchema)
  .handler(async ({ data }) => {
    const { publishEmailCampaign } = await import("./email.server");
    return publishEmailCampaign(data);
  });

export const sendPracticeEmail = createServerFn({ method: "POST" })
  .validator(tokenSchema.extend({ practiceId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { sendPracticeStatusEmail } = await import("./email.server");
    return sendPracticeStatusEmail(data.accessToken, data.practiceId);
  });

export const sendCommunityEmail = createServerFn({ method: "POST" })
  .validator(tokenSchema.extend({ commentId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { sendCommunityActivityEmail } = await import("./email.server");
    return sendCommunityActivityEmail(data.accessToken, data.commentId);
  });

export const sendPaymentEmail = createServerFn({ method: "POST" })
  .validator(tokenSchema.extend({ paymentId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { sendPaymentReceiptEmail } = await import("./email.server");
    const client = getSupabaseClient();
    const { data: userData, error } = await client.auth.getUser(data.accessToken);
    if (error || !userData.user) throw new Error("Sign in again before sending a payment receipt.");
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
      throw new Error("Only Council staff may send payment receipts.");
    }
    return sendPaymentReceiptEmail(data.paymentId);
  });

export async function sendEmailFromSession(
  input: Omit<z.infer<typeof campaignSchema>, "accessToken">,
) {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in again before sending email.");
  return sendEmailCampaign({
    data: { ...input, accessToken: data.session.access_token },
  });
}

export async function sendPracticeEmailFromSession(practiceId: string) {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in again before sending email.");
  return sendPracticeEmail({ data: { practiceId, accessToken: data.session.access_token } });
}

export async function sendCommunityEmailFromSession(commentId: string) {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in again before sending email.");
  return sendCommunityEmail({ data: { commentId, accessToken: data.session.access_token } });
}

export async function sendPaymentEmailFromSession(paymentId: string) {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in again before sending email.");
  return sendPaymentEmail({ data: { paymentId, accessToken: data.session.access_token } });
}
