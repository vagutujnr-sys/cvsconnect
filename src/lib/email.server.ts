import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type EmailEnvironment = {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  EMAILER_API_URL?: string;
  EMAILER_API_TOKEN?: string;
};

const staffRoles = ["registrar", "finance", "moderator", "admin", "super_admin"];
const recipientGroups = [
  "all_members",
  "active_members",
  "outstanding_subscriptions",
  "selected_members",
] as const;
type RecipientGroup = (typeof recipientGroups)[number];
type ChannelDelivery = {
  status: "sent" | "failed" | "skipped";
  error?: string;
  message_id?: string | null;
};
type NotificationDelivery = { email: ChannelDelivery; sms: ChannelDelivery };

function serviceClient() {
  const env = process.env as EmailEnvironment;
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Server email notifications are not configured.");
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function emailerSettings() {
  const env = process.env as EmailEnvironment;
  const url = env.EMAILER_API_URL ?? "https://emailer.cvsz.co.zw/index.php";
  if (!env.EMAILER_API_TOKEN) {
    throw new Error("EMAILER_API_TOKEN is missing from the server environment.");
  }
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("EMAILER_API_URL must be a valid HTTPS URL.");
  }
  if (parsedUrl.protocol !== "https:") {
    throw new Error("EMAILER_API_URL must use HTTPS.");
  }
  return { url: parsedUrl.toString(), token: env.EMAILER_API_TOKEN };
}

async function sendEmail(input: {
  to: string;
  phone: string;
  name: string;
  subject: string;
  body: string;
  sendSms?: boolean;
  template?: "verification";
  verificationCode?: string;
}): Promise<NotificationDelivery> {
  const { url, token } = emailerSettings();
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "x-emailer-token": token,
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      to: input.to,
      phone: input.phone,
      name: input.name,
      subject: input.subject,
      body: input.body,
      send_sms: input.sendSms ?? false,
      ...(input.template ? { template: input.template } : {}),
      ...(input.verificationCode ? { verification_code: input.verificationCode } : {}),
    }),
    signal: AbortSignal.timeout(125000),
  });
  const result: unknown = await response.json().catch(() => null);
  if (
    !response.ok ||
    typeof result !== "object" ||
    result === null ||
    !("success" in result) ||
    result.success !== true
  ) {
    const message =
      typeof result === "object" && result !== null && "error" in result
        ? String(result.error)
        : `Email API request failed (HTTP ${response.status}).`;
    throw new Error(message);
  }
  const channelDelivery = (value: unknown, channel: string): ChannelDelivery => {
    const statusValues = ["sent", "failed", "skipped"] as const;
    if (
      typeof value !== "object" ||
      value === null ||
      !("status" in value) ||
      typeof value.status !== "string" ||
      !statusValues.includes(value.status as (typeof statusValues)[number])
    ) {
      throw new Error(`Email API returned an invalid ${channel} delivery status.`);
    }
    return {
      status: value.status,
      ...("error" in value && typeof value.error === "string" ? { error: value.error } : {}),
      ...("message_id" in value &&
      (typeof value.message_id === "string" || value.message_id === null)
        ? { message_id: value.message_id }
        : {}),
    };
  };
  if (!("email" in result) || !("sms" in result)) {
    throw new Error("Email API response omitted email or SMS results.");
  }
  return {
    email: channelDelivery(result.email, "email"),
    sms: channelDelivery(result.sms, "SMS"),
  };
}

export async function sendMemberEmailOtp(to: string, code: string) {
  const delivery = await sendEmail({
    to,
    phone: "",
    name: "Member",
    subject: "Your CVSZ verification code",
    body: "Use the verification code below to continue creating or recovering your CVSZ Connect account.",
    sendSms: false,
    template: "verification",
    verificationCode: code,
  });
  if (delivery.email.status !== "sent") {
    throw new Error(delivery.email.error ?? "The verification email was not accepted.");
  }
}

async function authorizeStaff(accessToken: string) {
  const client = serviceClient();
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user) throw new Error("Sign in again before sending email.");
  const { data: profile, error: profileError } = await client
    .from("user_profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();
  if (profileError || !profile || !staffRoles.includes(profile.role)) {
    throw new Error("Only Council staff may send email notifications.");
  }
  return { client, userId: data.user.id };
}

export async function publishEmailCampaign(input: {
  accessToken: string;
  title: string;
  body: string;
  category: "council" | "payments" | "community" | "practices";
  recipients: RecipientGroup;
  memberIds: string[];
  sendSms?: boolean;
}) {
  const { client, userId } = await authorizeStaff(input.accessToken);
  if (input.recipients === "selected_members" && input.memberIds.length === 0) {
    throw new Error("Select at least one recipient.");
  }
  const sendSms = input.sendSms === true;
  let membersQuery = client.from("members").select("id,full_name,email,phone");
  if (input.recipients === "active_members") {
    membersQuery = membersQuery.eq("membership_status", "active");
  } else if (input.recipients === "outstanding_subscriptions") {
    membersQuery = membersQuery.neq("subscription_status", "paid");
  } else if (input.recipients === "selected_members") {
    membersQuery = membersQuery.in("id", input.memberIds);
  }
  const { data: members, error: membersError } = await membersQuery;
  if (membersError) throw new Error("Unable to load email recipients.");
  if (!members?.length) throw new Error("There are no members in the selected recipient group.");

  const { data: campaign, error: campaignError } = await client
    .from("notification_campaigns")
    .insert({
      title: input.title,
      body: input.body,
      category: input.category,
      recipient_group: input.recipients,
      recipient_count: members.length,
      email_requested: true,
      sms_requested: sendSms,
      whatsapp_requested: false,
      status: "sent",
      sent_at: null,
      created_by: userId,
    })
    .select("id")
    .single();
  if (campaignError || !campaign) {
    const detail =
      typeof campaignError?.message === "string" && campaignError.message.trim()
        ? campaignError.message
        : "The notification campaign table rejected the insert.";
    throw new Error(`Unable to create the email campaign record: ${detail}`);
  }

  const deliveries: {
    campaign_id: string;
    member_id: string;
    channel: string;
    status: "sent" | "failed" | "skipped";
    error_message: string | null;
    provider_reference: string | null;
    sent_at: string | null;
  }[] = [];
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let smsSent = 0;
  let smsFailed = 0;
  let smsSkipped = 0;
  for (let index = 0; index < members.length; index += 8) {
    const batch = members.slice(index, index + 8);
    const results = await Promise.all(
      batch.map(async (member) => {
        const address = typeof member.email === "string" ? member.email.trim() : "";
        const phone = typeof member.phone === "string" ? member.phone.trim() : "";
        if (!address && (!sendSms || !phone)) {
          return {
            member,
            result: {
              email: { status: "skipped" as const, error: "No email address is recorded." },
              sms: {
                status: "skipped" as const,
                error: sendSms ? "No phone number is recorded." : "SMS was not requested.",
              },
            },
          };
        }
        try {
          const result = await sendEmail({
            to: address,
            phone,
            name: member.full_name,
            subject: input.title,
            body: input.body,
            sendSms,
          });
          return { member, result };
        } catch (cause) {
          const error = cause instanceof Error ? cause.message : "Notification delivery failed.";
          return {
            member,
            result: {
              email: { status: address ? ("failed" as const) : ("skipped" as const), error },
              sms: {
                status: sendSms && phone ? ("failed" as const) : ("skipped" as const),
                ...(sendSms ? { error } : {}),
              },
            },
          };
        }
      }),
    );
    for (const result of results) {
      const channels = sendSms ? (["email", "sms"] as const) : (["email"] as const);
      for (const channel of channels) {
        const delivery = result.result[channel];
        if (delivery.status === "sent" && channel === "email") sent += 1;
        if (delivery.status === "failed" && channel === "email") failed += 1;
        if (delivery.status === "skipped" && channel === "email") skipped += 1;
        if (delivery.status === "sent" && channel === "sms") smsSent += 1;
        if (delivery.status === "failed" && channel === "sms") smsFailed += 1;
        if (delivery.status === "skipped" && channel === "sms") smsSkipped += 1;
        deliveries.push({
          campaign_id: campaign.id,
          member_id: result.member.id,
          channel,
          status: delivery.status,
          error_message: delivery.error ?? null,
          provider_reference: delivery.message_id ?? null,
          sent_at: delivery.status === "sent" ? new Date().toISOString() : null,
        });
      }
    }
  }
  const { error: deliveryError } = await client.from("notification_deliveries").insert(deliveries);
  if (deliveryError) {
    const detail =
      typeof deliveryError.message === "string" && deliveryError.message.trim()
        ? deliveryError.message
        : "Unknown database error.";
    throw new Error(`Emails were processed, but campaign delivery results could not be saved: ${detail}`);
  }
  const finalStatus = failed + smsFailed > 0 ? "failed" : "sent";
  await client
    .from("notification_campaigns")
    .update({ status: finalStatus, sent_at: new Date().toISOString() })
    .eq("id", campaign.id);
  return { sent, failed, skipped, smsSent, smsFailed, smsSkipped, campaignId: campaign.id };
}

async function sendMemberEmail(
  client: SupabaseClient,
  memberId: string,
  subject: string,
  body: string,
  sendSms = false,
) {
  const { data: member, error } = await client
    .from("members")
    .select("full_name,email,phone")
    .eq("id", memberId)
    .single();
  if (error || !member) throw new Error("The member email recipient could not be loaded.");
  const email = member.email?.trim() ?? "";
  const phone = member.phone?.trim() ?? "";
  if (!email && (!sendSms || !phone)) {
    return {
      sent: false,
      smsSent: false,
      skipped: true,
      email: { status: "skipped", error: "No email address is recorded." },
      sms: { status: "skipped", error: "No phone number is recorded." },
    };
  }
  const delivery = await sendEmail({
    to: email,
    phone,
    name: member.full_name,
    subject,
    body,
    sendSms,
  });
  return {
    sent: delivery.email.status === "sent",
    smsSent: delivery.sms.status === "sent",
    skipped: delivery.email.status === "skipped" && delivery.sms.status === "skipped",
    email: delivery.email,
    sms: delivery.sms,
  };
}

async function recordMemberNotificationDeliveries(
  client: SupabaseClient,
  memberId: string,
  result: { email: ChannelDelivery; sms: ChannelDelivery },
) {
  const now = new Date().toISOString();
  const { error } = await client.from("notification_deliveries").insert(
    (["email", "sms"] as const).map((channel) => {
      const delivery = result[channel];
      return {
        member_id: memberId,
        channel,
        status: delivery.status,
        provider_reference: delivery.message_id ?? null,
        error_message: delivery.error ?? null,
        sent_at: delivery.status === "sent" ? now : null,
      };
    }),
  );
  if (error) {
    throw new Error("Email/SMS was processed, but its delivery results could not be saved.");
  }
}

export async function sendPracticeStatusEmail(accessToken: string, practiceId: string) {
  const { client } = await authorizeStaff(accessToken);
  const { data: practice, error } = await client
    .from("practices")
    .select("id,name,status,review_note,member_id")
    .eq("id", practiceId)
    .single();
  if (error || !practice) throw new Error("The practice record could not be loaded for email.");
  const body = [
    `The registration status for ${practice.name} is now: ${practice.status.replaceAll("_", " ")}.`,
    practice.review_note ? `Registrar's note: ${practice.review_note}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const result = await sendMemberEmail(
    client,
    practice.member_id,
    "Practice registration update",
    body,
  );
  await recordMemberNotificationDeliveries(client, practice.member_id, result);
  if (!result.skipped && !result.sent && !result.smsSent) {
    throw new Error(
      result.email.error ?? result.sms.error ?? "Email and SMS notification were not accepted.",
    );
  }
  return {
    sent: result.sent ? 1 : 0,
    smsSent: result.smsSent ? 1 : 0,
    skipped: result.skipped ? 1 : 0,
    email: result.email,
    sms: result.sms,
  };
}

export async function sendCommunityActivityEmail(accessToken: string, commentId: string) {
  const client = serviceClient();
  const { data: userData, error: authError } = await client.auth.getUser(accessToken);
  if (authError || !userData.user) throw new Error("Sign in again before posting a comment.");
  const { data: comment, error: commentError } = await client
    .from("post_comments")
    .select("id,post_id,author_user_id")
    .eq("id", commentId)
    .single();
  if (commentError || !comment || comment.author_user_id !== userData.user.id) {
    throw new Error("The comment could not be verified for its email notification.");
  }
  const { data: commenter, error: commenterError } = await client
    .from("members")
    .select("id,full_name")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();
  if (commenterError) throw new Error("Unable to identify the comment author.");
  const { data: post, error: postError } = await client
    .from("posts")
    .select("title,author_member_id")
    .eq("id", comment.post_id)
    .single();
  if (postError || !post) throw new Error("The community post could not be loaded for email.");
  if (!post.author_member_id || post.author_member_id === commenter?.id) {
    return { sent: 0, skipped: 1 };
  }
  const { data: claimed, error: claimError } = await client.rpc(
    "claim_community_comment_email_notification",
    { p_comment_id: comment.id },
  );
  if (claimError) throw new Error("Unable to claim the community comment email.");
  if (!claimed) return { sent: 0, skipped: 1 };
  try {
    const result = await sendMemberEmail(
      client,
      post.author_member_id,
      "New comment on your CVSZ community post",
      `${commenter?.full_name ?? "A member"} commented on “${post.title}”. Sign in to CVSZ Connect to view the comment.`,
    );
    if (!result.skipped && !result.sent && !result.smsSent) {
      throw new Error(
        result.email.error ?? result.sms.error ?? "Email and SMS notification were not accepted.",
      );
    }
    const status = result.skipped ? "skipped" : result.sent || result.smsSent ? "sent" : "failed";
    await recordMemberNotificationDeliveries(client, post.author_member_id, result);
    const { error: updateError } = await client
      .from("community_comment_email_notifications")
      .update({ status, error_message: null, updated_at: new Date().toISOString() })
      .eq("comment_id", comment.id);
    if (updateError) {
      throw new Error("Comment email was processed, but its delivery status could not be saved.");
    }
    return result;
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Community comment email failed.";
    const { error: updateError } = await client
      .from("community_comment_email_notifications")
      .update({ status: "failed", error_message: message, updated_at: new Date().toISOString() })
      .eq("comment_id", comment.id);
    throw new Error(updateError ? `${message} The delivery failure could not be saved.` : message);
  }
}

export async function sendPaymentReceiptEmail(paymentId: string) {
  const client = serviceClient();
  const { data: payment, error: paymentError } = await client
    .from("payments")
    .select("id,member_id,reference,amount,status")
    .eq("id", paymentId)
    .single();
  if (paymentError || !payment) throw new Error("Unable to load payment for the email receipt.");
  if (payment.status !== "paid") return;
  const { data: claimed, error: claimError } = await client.rpc(
    "claim_payment_email_notification",
    { p_payment_id: payment.id },
  );
  if (claimError) throw new Error("Unable to claim the payment receipt email.");

  const emailClaimed = claimed === true;
  let smsClaimed = false;
  try {
    const { data: member, error: memberError } = await client
      .from("members")
      .select("full_name,email,phone")
      .eq("id", payment.member_id)
      .single();
    if (memberError || !member)
      throw new Error("Member details for the payment receipt are unavailable.");
    const { data: smsClaim, error: smsClaimError } = await client.rpc(
      "claim_payment_sms_notification",
      { p_payment_id: payment.id },
    );
    if (smsClaimError) {
      console.error("Could not claim the payment confirmation SMS.", smsClaimError.message);
    } else {
      smsClaimed = smsClaim === true;
    }

    const emailAddress = member.email?.trim() ?? "";
    const phone = member.phone?.trim() ?? "";
    if (!emailClaimed && !smsClaimed) return;
    if (emailClaimed && !emailAddress && !smsClaimed) {
      const { error: skipError } = await client
        .from("payment_email_notifications")
        .update({
          status: "skipped",
          error_message: "The member does not have a contact email address.",
          updated_at: new Date().toISOString(),
        })
        .eq("payment_id", payment.id);
      if (skipError) throw new Error("The skipped payment receipt status could not be saved.");
      return;
    }

    const delivery = await sendEmail({
      to: emailClaimed ? emailAddress : "",
      phone,
      name: member.full_name,
      subject: "CVSZ payment received",
      body: `We received your payment of USD ${Number(payment.amount).toFixed(2)} (reference ${payment.reference}). Thank you.`,
      sendSms: smsClaimed,
    });
    if (smsClaimed) {
      const sms = delivery.sms;
      const { error: smsUpdateError } = await client
        .from("payment_sms_notifications")
        .update({
          status: sms.status,
          provider_reference: sms.message_id ?? null,
          error_message: sms.error ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("payment_id", payment.id);
      if (smsUpdateError) {
        throw new Error("SMS was processed, but its delivery result could not be saved.");
      }
    }
    if (emailClaimed) {
      const emailStatus = emailAddress ? delivery.email.status : "skipped";
      const { error: updateError } = await client
        .from("payment_email_notifications")
        .update({
          status: emailStatus,
          error_message: delivery.email.error ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("payment_id", payment.id);
      if (updateError) throw new Error("The payment receipt delivery result could not be saved.");
      if (emailStatus === "failed") {
        throw new Error(delivery.email.error ?? "The payment receipt email was not accepted.");
      }
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Payment receipt email failed.";
    if (smsClaimed) {
      await client
        .from("payment_sms_notifications")
        .update({
          status: "failed",
          error_message: message,
          updated_at: new Date().toISOString(),
        })
        .eq("payment_id", payment.id);
    }
    if (emailClaimed) {
      const { error: updateError } = await client
        .from("payment_email_notifications")
        .update({ status: "failed", error_message: message, updated_at: new Date().toISOString() })
        .eq("payment_id", payment.id);
      throw new Error(updateError ? `${message} The failure status could not be saved.` : message);
    }
    throw cause;
  }
}

export async function sendPaymentReceiptEmailForUser(accessToken: string, paymentId: string) {
  const client = serviceClient();
  const { data: userData, error: userError } = await client.auth.getUser(accessToken);
  if (userError || !userData.user) throw new Error("Sign in again before sending a payment receipt.");

  const { data: payment, error: paymentError } = await client
    .from("payments")
    .select("member_id")
    .eq("id", paymentId)
    .maybeSingle();
  if (paymentError || !payment) throw new Error("Unable to load payment for the email receipt.");

  const [{ data: profile, error: profileError }, { data: member, error: memberError }] =
    await Promise.all([
      client
        .from("user_profiles")
        .select("role")
        .eq("id", userData.user.id)
        .maybeSingle(),
      client
        .from("members")
        .select("auth_user_id")
        .eq("id", payment.member_id)
        .maybeSingle(),
    ]);
  if (profileError || memberError) {
    throw new Error("Unable to verify permission to send the payment receipt.");
  }

  const isStaff = profile !== null && staffRoles.includes(profile.role);
  const isPaymentOwner = member?.auth_user_id === userData.user.id;
  if (!isStaff && !isPaymentOwner) {
    throw new Error("You can only send a receipt notification for your own payment.");
  }

  return sendPaymentReceiptEmail(paymentId);
}
