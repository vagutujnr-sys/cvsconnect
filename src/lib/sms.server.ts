import { createClient } from "@supabase/supabase-js";

type SmsEnvironment = {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SMSPOP_API_TOKEN?: string;
  SMSPOP_SENDER_ID?: string;
};

function serviceClient() {
  const env = process.env as SmsEnvironment;
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Server notification processing is not configured.");
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function smsSettings() {
  const env = process.env as SmsEnvironment;
  if (!env.SMSPOP_API_TOKEN) throw new Error("SMSPoP is not configured. Contact the Registrar.");
  if (!env.SMSPOP_SENDER_ID) {
    throw new Error(
      "Configure an approved SMSPoP sender ID in the server environment before sending SMS.",
    );
  }
  return { token: env.SMSPOP_API_TOKEN, senderId: env.SMSPOP_SENDER_ID };
}

function normalizeZimbabwePhone(value: string | null) {
  const digits = value?.replace(/\D/g, "") ?? "";
  if (/^2637\d{8}$/.test(digits)) return digits;
  if (/^07\d{8}$/.test(digits)) return `263${digits.slice(1)}`;
  if (/^7\d{8}$/.test(digits)) return `263${digits}`;
  return null;
}

async function postSmsCampaign(name: string, message: string, phones: string[]) {
  const { token, senderId } = smsSettings();
  const response = await fetch("https://smspop.co.zw/api/campaigns", {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      name: name.slice(0, 255),
      message: message.slice(0, 2000),
      sender_id: senderId,
      contact_import_method: "manual",
      manual_contacts: phones.join(","),
    }),
  });
  const result: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const messageText =
      typeof result === "object" && result !== null && "message" in result
        ? String(result.message)
        : `SMSPoP request failed (HTTP ${response.status}).`;
    throw new Error(messageText);
  }
  if (
    typeof result !== "object" ||
    result === null ||
    !("success" in result) ||
    result.success !== true ||
    !("data" in result) ||
    typeof result.data !== "object" ||
    result.data === null ||
    !("contacts" in result.data) ||
    !Array.isArray(result.data.contacts)
  ) {
    throw new Error("SMSPoP returned an invalid campaign response.");
  }
  return result.data.contacts as {
    phone?: string;
    status?: string;
    message_id?: string | number;
    reason?: string;
  }[];
}

async function authorizeStaff(accessToken: string) {
  const client = serviceClient();
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user) throw new Error("Sign in again before sending SMS.");
  const { data: profile, error: profileError } = await client
    .from("user_profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();
  if (
    profileError ||
    !profile ||
    !["registrar", "finance", "moderator", "admin", "super_admin"].includes(profile.role)
  ) {
    throw new Error("Only Council staff may send SMS notifications.");
  }
  return { client, userId: data.user.id };
}

export async function publishSmsNotification(input: {
  accessToken: string;
  title: string;
  body: string;
  category: string;
  recipients: "all_members" | "active_members" | "outstanding_subscriptions" | "selected_members";
  memberIds: string[];
}) {
  const { client, userId } = await authorizeStaff(input.accessToken);
  const filters = {
    all_members: null,
    active_members: "active",
    outstanding_subscriptions: "outstanding",
    selected_members: null,
  } as const;
  let membersQuery = client
    .from("members")
    .select("id,phone,membership_status,subscription_status");
  if (filters[input.recipients] === "active")
    membersQuery = membersQuery.eq("membership_status", "active");
  if (filters[input.recipients] === "outstanding")
    membersQuery = membersQuery.neq("subscription_status", "paid");
  if (input.recipients === "selected_members") {
    if (!input.memberIds.length) throw new Error("Select at least one recipient.");
    membersQuery = membersQuery.in("id", input.memberIds);
  }
  const { data: members, error: memberError } = await membersQuery;
  if (memberError) throw new Error("Unable to load SMS recipients.");
  if (!members?.length) throw new Error("There are no members in the selected recipient group.");

  const contacts = members
    .map((member) => ({ id: member.id as string, phone: normalizeZimbabwePhone(member.phone) }))
    .filter((member): member is { id: string; phone: string } => !!member.phone);
  if (!contacts.length) throw new Error("No recipients have a valid Zimbabwe mobile number.");

  const { data: campaign, error: campaignError } = await client
    .from("notification_campaigns")
    .insert({
      title: input.title,
      body: input.body,
      category: input.category,
      recipient_group: input.recipients,
      recipient_count: contacts.length,
      sms_requested: true,
      created_by: userId,
    })
    .select("id")
    .single();
  if (campaignError || !campaign) throw new Error("Unable to create the SMS campaign record.");

  let providerContacts: Awaited<ReturnType<typeof postSmsCampaign>>;
  try {
    providerContacts = await postSmsCampaign(
      input.title,
      `CVSZ: ${input.title}\n${input.body}`,
      contacts.map((contact) => contact.phone),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "SMS delivery failed.";
    const { error: logError } = await client.from("notification_deliveries").insert(
      contacts.map((contact) => ({
        campaign_id: campaign.id,
        member_id: contact.id,
        channel: "sms",
        status: "failed",
        error_message: message,
      })),
    );
    if (logError)
      throw new Error(`${message} Additionally, SMS delivery failures could not be logged.`);
    throw error;
  }

  const providerByPhone = new Map(
    providerContacts
      .filter((contact): contact is typeof contact & { phone: string } => Boolean(contact.phone))
      .map((contact) => [normalizeZimbabwePhone(contact.phone) ?? contact.phone, contact]),
  );
  const deliveries = contacts.map((recipient) => {
    const contact = providerByPhone.get(recipient.phone);
    const sent = contact?.status === "sent";
    return {
      campaign_id: campaign.id,
      member_id: recipient.id,
      channel: "sms",
      status: sent ? "sent" : "failed",
      provider_reference: contact?.message_id == null ? null : String(contact.message_id),
      error_message: sent
        ? null
        : (contact?.reason ?? `SMSPoP status: ${contact?.status ?? "missing result"}`),
      sent_at: sent ? new Date().toISOString() : null,
    };
  });
  const { error: deliveryError } = await client.from("notification_deliveries").insert(deliveries);
  if (deliveryError) throw new Error("SMS was submitted, but delivery results could not be saved.");
  const sent = deliveries.filter((delivery) => delivery.status === "sent").length;
  const failed = contacts.length - sent;
  return { sent, failed, campaignId: campaign.id };
}
