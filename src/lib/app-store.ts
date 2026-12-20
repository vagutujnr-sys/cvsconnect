import { useSyncExternalStore } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { initiatePaynowPayment, refreshPaynowPayment } from "@/lib/paynow";
import type { PaynowTestScenario } from "@/lib/member-payment";
import {
  sendCommunityEmailFromSession,
  sendEmailFromSession,
  sendPaymentEmailFromSession,
  sendPracticeEmailFromSession,
} from "@/lib/email";
import { sendSmsNotification } from "@/lib/sms";
import { signInMember } from "@/lib/member-auth";
import { money } from "@/lib/format";
import type {
  AppNotification,
  AppState,
  Gazette,
  GazetteEntry,
  Member,
  NotificationCategory,
  Payment,
  PaymentProduct,
  PaymentStatus,
  Post,
  PostCategory,
  Practice,
  PracticeStatus,
  Settings,
} from "@/lib/types";

// Supabase rows are runtime-shaped until generated database types are added.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Fields are normalized into domain types at the store boundary.
type Row = any;

const EMPTY_SETTINGS: Settings = {
  councilName: "",
  councilEmail: "",
  councilPhone: "",
  councilAddress: "",
  annualFee: 0,
  lateFee: 0,
  periodStart: "",
  periodEnd: "",
  gracePeriodDays: 0,
  categories: [],
  communityCategories: [],
  emailNotifications: false,
  whatsappNotifications: false,
  reminderDaysBefore: 0,
  admins: [],
};
const emptyState = (): AppState => ({
  currentMemberId: "",
  members: [],
  payments: [],
  paymentProducts: [],
  practices: [],
  posts: [],
  adminPosts: [],
  notifications: [],
  sentNotifications: [],
  gazettes: [],
  gazetteEntries: [],
  settings: EMPTY_SETTINGS,
  role: null,
  loading: true,
  error: null,
});

export const isAdminRole = (role: string | null) => role === "admin" || role === "super_admin";

function assertAdmin() {
  if (!isAdminRole(state.role)) throw new Error("Only administrators may delete records.");
}

const serverState = emptyState();

let state = emptyState();
const listeners = new Set<() => void>();
let authSubscription: { unsubscribe: () => void } | undefined;
let notificationSubscription: { unsubscribe: () => unknown } | undefined;
let memberSubscription: { unsubscribe: () => unknown } | undefined;
let subscribedMemberId = "";
let notificationPollInterval: number | undefined;
let refreshPromise: Promise<void> | undefined;
let seenNotificationIds = new Set<string>();
let notificationBaselineLoaded = false;
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function assertNoError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

function titleCase(value: string) {
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const memberStatus = (value: string): Member["status"] => titleCase(value) as Member["status"];
const subscriptionStatus = (value: string): Member["subscription"] =>
  titleCase(value) as Member["subscription"];
const paymentStatus = (value: string): PaymentStatus => titleCase(value) as PaymentStatus;
const practiceStatus = (value: string): PracticeStatus =>
  value === "requires_information"
    ? "Requires Additional Information"
    : (titleCase(value) as PracticeStatus);
const notificationCategory = (value: string): NotificationCategory =>
  titleCase(value) as NotificationCategory;

function mapMember(row: Row, qualifications: string[], photoUrl?: string): Member {
  return {
    id: row.id,
    name: row.full_name,
    regNo: row.registration_number,
    email: row.email ?? "",
    phone: row.phone ?? "",
    whatsappNotifications: Boolean(row.whatsapp_notifications),
    province: row.province,
    category: row.registration_category,
    status: memberStatus(row.membership_status),
    subscription: subscriptionStatus(row.subscription_status),
    paidUntil: row.paid_until ?? "",
    registeredOn: row.registered_on ?? "",
    qualifications,
    address: row.address ?? "",
    idNumber: row.national_id ?? "",
    ...(photoUrl ? { photo: photoUrl } : {}),
  };
}

async function loadState() {
  const supabase = getSupabaseClient();
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  assertNoError(sessionError);
  const session = sessionData.session;
  if (!session) {
    subscribeToCurrentMember("");
    seenNotificationIds = new Set();
    notificationBaselineLoaded = false;
    state = { ...emptyState(), loading: false };
    emit();
    return;
  }

  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("id", session.user.id)
    .maybeSingle();
  assertNoError(profileError);
  const role = typeof profile?.role === "string" ? profile.role : null;

  const [
    { data: memberRows, error: membersError },
    { data: qualificationRows, error: qualificationsError },
    { data: paymentRows, error: paymentsError },
    { data: productRows, error: productsError },
    { data: practiceRows, error: practicesError },
    { data: documentRows, error: documentsError },
    { data: postRows, error: postsError },
    { data: commentRows, error: commentsError },
    { data: reactionRows, error: reactionsError },
    { data: bookmarkRows, error: bookmarksError },
    { data: reportRows, error: reportsError },
    { data: notificationRows, error: notificationsError },
    { data: campaignRows, error: campaignsError },
    { data: settingsRow, error: settingsError },
    { data: registrationCategoryRows, error: registrationCategoriesError },
    { data: communityCategoryRows, error: communityCategoriesError },
    { data: gazetteRows, error: gazettesError },
  ] = await Promise.all([
    supabase.from("members").select("*").order("full_name"),
    supabase
      .from("member_qualifications")
      .select("member_id,qualification,position")
      .order("position"),
    supabase.from("payments").select("*").order("created_at", { ascending: false }),
    supabase.from("payment_products").select("*").order("name"),
    supabase.from("practices").select("*").order("submitted_at", { ascending: false }),
    supabase
      .from("practice_documents")
      .select("practice_id,file_name,storage_path")
      .order("uploaded_at"),
    supabase
      .from("posts")
      .select("*")
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase.from("post_comments").select("*").order("created_at"),
    supabase.from("post_reactions").select("post_id,member_id"),
    supabase.from("post_bookmarks").select("post_id,member_id"),
    supabase.from("post_reports").select("post_id,status"),
    supabase.from("notifications").select("*").order("created_at", { ascending: false }),
    supabase.from("notification_campaigns").select("*").order("created_at", { ascending: false }),
    supabase.from("app_settings").select("*").eq("id", true).maybeSingle(),
    supabase.from("registration_categories").select("name").eq("active", true).order("position"),
    supabase.from("community_categories").select("name").eq("active", true).order("position"),
    supabase.from("gazettes").select("*").order("year", { ascending: false }),
  ]);
  for (const error of [
    membersError,
    qualificationsError,
    paymentsError,
    productsError,
    practicesError,
    documentsError,
    postsError,
    commentsError,
    reactionsError,
    bookmarksError,
    reportsError,
    notificationsError,
    campaignsError,
    settingsError,
    registrationCategoriesError,
    communityCategoriesError,
    gazettesError,
  ])
    assertNoError(error);
  const gazetteIds = (gazetteRows ?? []).map((row: Row) => row.id);
  let gazetteEntryRows: Row[] = [];
  if (gazetteIds.length) {
    const { data, error } = await supabase
      .from("gazette_entries")
      .select("*")
      .in("gazette_id", gazetteIds);
    assertNoError(error);
    gazetteEntryRows = data ?? [];
  }

  const membersById = new Map((memberRows ?? []).map((member: Row) => [member.id, member]));
  const qualificationsByMember = new Map<string, string[]>();
  for (const row of qualificationRows ?? []) {
    const list = qualificationsByMember.get(row.member_id) ?? [];
    list.push(row.qualification);
    qualificationsByMember.set(row.member_id, list);
  }
  const memberId =
    (memberRows ?? []).find((member: Row) => member.auth_user_id === session.user.id)?.id ?? "";

  const memberPhotoUrls = new Map<string, string>();
  const photoMemberIds = new Set<string>([
    memberId,
    ...(postRows ?? []).map((row: Row) => row.author_member_id).filter(Boolean),
    ...(commentRows ?? []).map((row: Row) => row.author_member_id).filter(Boolean),
  ]);
  await Promise.all(
    [...photoMemberIds].map(async (photoMemberId) => {
      const photoRow = (memberRows ?? []).find((member: Row) => member.id === photoMemberId);
      if (!photoRow?.photo_path) return;
      const { data } = await supabase.storage
        .from("member-files")
        .createSignedUrl(photoRow.photo_path, 3600);
      if (data?.signedUrl) memberPhotoUrls.set(photoMemberId, data.signedUrl);
    }),
  );

  const memberList = (memberRows ?? []).map((row: Row) =>
    mapMember(row, qualificationsByMember.get(row.id) ?? []),
  );
  const currentMember = memberList.find((member) => member.id === memberId);

  let photoUrl: string | undefined;
  if (currentMember) {
    const currentRow = (memberRows ?? []).find((row: Row) => row.id === currentMember.id);
    if (currentRow?.photo_path) {
      const { data } = await supabase.storage
        .from("member-files")
        .createSignedUrl(currentRow.photo_path, 3600);
      photoUrl = data?.signedUrl;
      if (photoUrl) currentMember.photo = photoUrl;
    }
  }

  const payments: Payment[] = (paymentRows ?? []).map((row: Row) => ({
    id: row.id,
    memberId: row.member_id,
    memberName: membersById.get(row.member_id)?.full_name ?? "",
    description: row.description,
    amount: Number(row.amount),
    date: row.paid_at ?? row.created_at,
    reference: row.reference,
    method: row.method ?? row.provider,
    status: paymentStatus(row.status),
    proof: Boolean(row.proof_path),
    ...(row.proof_path ? { proofPath: row.proof_path } : {}),
    provider: row.provider,
  }));
  const documentsByPractice = new Map<string, string[]>();
  const documentLinksByPractice = new Map<string, { name: string; path: string }[]>();
  for (const row of documentRows ?? []) {
    const list = documentsByPractice.get(row.practice_id) ?? [];
    list.push(row.file_name);
    documentsByPractice.set(row.practice_id, list);
    const links = documentLinksByPractice.get(row.practice_id) ?? [];
    links.push({ name: row.file_name, path: row.storage_path });
    documentLinksByPractice.set(row.practice_id, links);
  }
  const practices: Practice[] = (practiceRows ?? []).map((row: Row) => ({
    id: row.id,
    memberId: row.member_id,
    memberName: membersById.get(row.member_id)?.full_name ?? "",
    name: row.name,
    address: row.address,
    city: row.city,
    phone: row.phone ?? "",
    email: row.email ?? "",
    category: row.category,
    services: row.services ?? [],
    status: practiceStatus(row.status),
    submitted: row.submitted_at,
    location: row.location ?? "",
    documents: documentsByPractice.get(row.id) ?? [],
    documentLinks: documentLinksByPractice.get(row.id) ?? [],
    ...(row.review_note ? { note: row.review_note } : {}),
  }));

  const currentReactions = new Set(
    (reactionRows ?? [])
      .filter((row: Row) => row.member_id === memberId)
      .map((row: Row) => row.post_id),
  );
  const currentBookmarks = new Set(
    (bookmarkRows ?? [])
      .filter((row: Row) => row.member_id === memberId)
      .map((row: Row) => row.post_id),
  );
  const commentsByPost = new Map<string, Row[]>();
  for (const row of commentRows ?? []) {
    const list = commentsByPost.get(row.post_id) ?? [];
    list.push(row);
    commentsByPost.set(row.post_id, list);
  }
  const reportsByPost = new Set(
    (reportRows ?? []).filter((row: Row) => row.status === "open").map((row: Row) => row.post_id),
  );
  const adminPosts: Post[] = (postRows ?? []).map((row: Row) => ({
    id: row.id,
    author: row.is_official ? "CVSZ" : (membersById.get(row.author_member_id)?.full_name ?? ""),
    authorId: row.author_member_id ?? row.author_user_id ?? "",
    authorPhoto: row.is_official ? undefined : memberPhotoUrls.get(row.author_member_id),
    authorRegNo: row.is_official ? undefined : membersById.get(row.author_member_id)?.registration_number,
    authorVerified: row.is_official
      ? false
      : (() => {
          const member = membersById.get(row.author_member_id);
          return (
            member?.membership_status === "active" &&
            member?.subscription_status === "paid" &&
            Boolean(member?.paid_until) &&
            member!.paid_until >= new Date().toISOString().slice(0, 10)
          );
        })(),
    official: Boolean(row.is_official),
    category: row.category as PostCategory,
    title: row.title,
    body: row.body,
    image: row.image_path
      ? supabase.storage.from("community-posts").getPublicUrl(row.image_path).data.publicUrl
      : undefined,
    likes: row.likes_count,
    liked: currentReactions.has(row.id),
    bookmarked: currentBookmarks.has(row.id),
    comments: (commentsByPost.get(row.id) ?? []).map((comment) => ({
      id: comment.id,
      author: membersById.get(comment.author_member_id)?.full_name ?? "",
      authorPhoto: memberPhotoUrls.get(comment.author_member_id),
      authorVerified:
        membersById.get(comment.author_member_id)?.membership_status === "active" &&
        membersById.get(comment.author_member_id)?.subscription_status === "paid" &&
        Boolean(membersById.get(comment.author_member_id)?.paid_until) &&
        membersById.get(comment.author_member_id)!.paid_until >=
          new Date().toISOString().slice(0, 10),
      text: comment.body,
      date: comment.created_at,
    })),
    date: row.created_at,
    pinned: Boolean(row.is_pinned),
    reported: Boolean(row.is_reported) || reportsByPost.has(row.id),
  }));
  const posts: Post[] = (postRows ?? [])
    .map((row: Row, index: number) => (row.status === "published" ? adminPosts[index] : null))
    .filter((post: Post | null): post is Post => post !== null);
  const notifications: AppNotification[] = (notificationRows ?? []).map((row: Row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    category: notificationCategory(row.category),
    date: row.created_at,
    read: Boolean(row.read_at),
  }));
  const settings = settingsRow
    ? {
        councilName: settingsRow.council_name,
        councilEmail: settingsRow.council_email,
        councilPhone: settingsRow.council_phone,
        councilAddress: settingsRow.council_address,
        annualFee: Number(settingsRow.annual_fee),
        lateFee: Number(settingsRow.late_fee),
        periodStart: settingsRow.period_start,
        periodEnd: settingsRow.period_end,
        gracePeriodDays: settingsRow.grace_period_days,
        categories: (registrationCategoryRows ?? []).map((row: Row) => row.name),
        communityCategories: (communityCategoryRows ?? []).map((row: Row) => row.name),
        emailNotifications: Boolean(settingsRow.email_notifications),
        whatsappNotifications: Boolean(settingsRow.whatsapp_notifications),
        reminderDaysBefore: settingsRow.reminder_days_before,
        admins: [],
      }
    : EMPTY_SETTINGS;
  state = {
    currentMemberId: memberId,
    members: memberList,
    payments,
    paymentProducts: (productRows ?? []).map((row: Row) => ({
      id: row.id,
      name: row.name,
      description: row.description ?? "",
      amount: Number(row.amount),
      active: Boolean(row.active),
    })) as PaymentProduct[],
    practices,
    posts,
    adminPosts: ["moderator", "registrar", "admin", "super_admin"].includes(role ?? "")
      ? adminPosts
      : [],
    notifications,
    sentNotifications: (campaignRows ?? []).map((row: Row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      category: titleCase(row.category),
      recipients: titleCase(row.recipient_group),
      recipientGroup: row.recipient_group,
      date: row.created_at,
      email: Boolean(row.email_requested),
      whatsapp: Boolean(row.whatsapp_requested),
      sms: Boolean(row.sms_requested),
    })),
    gazettes: (gazetteRows ?? []).map((row: Row) => ({
      year: row.year,
      status: row.status === "published" ? "Published" : "Draft",
      publishedOn: row.published_at ?? undefined,
      count: row.entry_count,
    })) as Gazette[],
    gazetteEntries: gazetteEntryRows.map((row) => ({
      gazetteId: row.gazette_id,
      year: (gazetteRows ?? []).find((gazette: Row) => gazette.id === row.gazette_id)?.year ?? 0,
      memberId: row.member_id,
      name: row.full_name,
      registrationNumber: row.registration_number,
      category: row.category,
      province: row.province,
    })) as GazetteEntry[],
    settings,
    role,
    loading: false,
    error: null,
  };
  subscribeToCurrentMember(memberId);
  const newNotifications = notifications.filter(
    (notification) => !seenNotificationIds.has(notification.id),
  );
  const notificationIds = new Set(notifications.map((notification) => notification.id));
  seenNotificationIds = notificationIds;
  if (notificationBaselineLoaded) {
    for (const notification of newNotifications.reverse()) {
      window.dispatchEvent(
        new CustomEvent("cvsz-notification", { detail: notification }),
      );
    }
  } else {
    notificationBaselineLoaded = true;
  }
  emit();
}

function subscribeToCurrentMember(memberId: string) {
  if (subscribedMemberId === memberId && memberSubscription) return;
  if (memberSubscription) void memberSubscription.unsubscribe();
  memberSubscription = undefined;
  subscribedMemberId = memberId;
  if (!memberId) return;

  memberSubscription = getSupabaseClient()
    .channel(`member-renewal-${memberId}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "members", filter: `id=eq.${memberId}` },
      (payload) => {
        const row = payload.new as Row;
        state = {
          ...state,
          members: state.members.map((member) =>
            member.id === memberId
              ? {
                  ...member,
                  ...(typeof row.paid_until === "string" || row.paid_until === null
                    ? { paidUntil: row.paid_until ?? "" }
                    : {}),
                  ...(typeof row.membership_status === "string"
                    ? { status: memberStatus(row.membership_status) }
                    : {}),
                  ...(typeof row.subscription_status === "string"
                    ? { subscription: subscriptionStatus(row.subscription_status) }
                    : {}),
                }
              : member,
          ),
        };
        emit();
      },
    )
    .subscribe((status) => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.error("Member renewal updates could not connect to realtime.");
      }
    });
}

export function hydrateStore() {
  if (typeof window === "undefined") return;
  try {
    if (!authSubscription) {
      const { data } = getSupabaseClient().auth.onAuthStateChange((_event, session) => {
        if (!session) {
          subscribeToCurrentMember("");
          state = { ...emptyState(), loading: false };
          emit();
        }
      });
      authSubscription = data.subscription;
    }
    if (state.loading || (!state.role && !state.members.length)) {
      void refreshStore();
    }
    if (!notificationSubscription) {
      const supabase = getSupabaseClient();
      const channel = supabase
        .channel("member-notifications")
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notifications" },
          (payload) => {
            const row = payload.new as Row;
            if (row.member_id !== state.currentMemberId) return;
            const notification = {
              id: row.id,
              title: row.title,
              body: row.body,
              category: notificationCategory(row.category),
              date: row.created_at,
              read: false,
            };
            if (state.notifications.some((item) => item.id === notification.id)) return;
            seenNotificationIds.add(notification.id);
            state = {
              ...state,
              notifications: [notification, ...state.notifications],
            };
            emit();
            window.dispatchEvent(
              new CustomEvent("cvsz-notification", { detail: notification }),
            );
          },
        )
        .subscribe((status) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            window.dispatchEvent(new CustomEvent("cvsz-realtime-fallback"));
          }
        });
      notificationSubscription = channel;
    }
    if (!notificationPollInterval) {
      notificationPollInterval = window.setInterval(() => {
        if (document.visibilityState === "visible") void refreshNotificationsOnly();
      }, 5000);
      window.addEventListener("focus", () => void refreshNotificationsOnly());
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") void refreshNotificationsOnly();
      });
    }
  } catch (cause) {
    state = {
      ...emptyState(),
      loading: false,
      error: cause instanceof Error ? cause.message : "Supabase is not configured.",
    };
    emit();
  }
}

export async function refreshStore() {
  if (refreshPromise) return refreshPromise;
  const timedLoad = Promise.race([
    loadState(),
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("Database loading timed out. Refresh the page and try again.")),
        15000,
      ),
    ),
  ]);
  refreshPromise = timedLoad
    .catch((cause: unknown) => {
      state = {
        ...emptyState(),
        loading: false,
        error: cause instanceof Error ? cause.message : "Unable to load account data.",
      };
      emit();
    })
    .finally(() => {
      refreshPromise = undefined;
    });
  return refreshPromise;
}

export async function refreshNotificationsOnly() {
  if (!state.currentMemberId) return;
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("member_id", state.currentMemberId)
      .order("created_at", { ascending: false });
    assertNoError(error);
    const notifications: AppNotification[] = (data ?? []).map((row: Row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      category: notificationCategory(row.category),
      date: row.created_at,
      read: Boolean(row.read_at),
    }));
    const newNotifications = notifications.filter(
      (notification) => !notification.read && !seenNotificationIds.has(notification.id),
    );
    if (newNotifications.length) {
      seenNotificationIds = new Set(notifications.map((notification) => notification.id));
      state = { ...state, notifications };
      emit();
      for (const notification of newNotifications.reverse()) {
        window.dispatchEvent(
          new CustomEvent("cvsz-notification", { detail: notification }),
        );
      }
    } else if (notifications.length !== state.notifications.length) {
      state = { ...state, notifications };
      emit();
    }
  } catch {
    // Realtime remains the primary live path; this fallback is intentionally non-blocking.
  }
}

async function mutate<T>(operation: () => Promise<T>) {
  const result = await operation();
  await refreshStore();
  if (state.error) throw new Error(state.error);
  return result;
}

export function useAppState(): AppState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => serverState,
  );
}

export function useCurrentMember(): Member {
  const current = useAppState().members.find((member) => member.id === state.currentMemberId);
  return (
    current ?? {
      id: "",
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
      registeredOn: "",
      qualifications: [],
      address: "",
      idNumber: "",
    }
  );
}

export function hasMemberPin(_memberId: string) {
  return Boolean(state.currentMemberId);
}

export async function updateMemberPin(pin: string) {
  if (!/^\d{6}$/.test(pin)) throw new Error("PIN must contain exactly 6 digits.");
  const { error } = await getSupabaseClient().auth.updateUser({ password: pin });
  assertNoError(error);
}

export async function verifyMemberPin(_memberId: string, pin: string) {
  if (!/^\d{6}$/.test(pin)) return false;
  const member = state.members.find((item) => item.id === _memberId);
  if (!member) return false;
  try {
    await signInMember(member.phone, pin);
    return true;
  } catch {
    return false;
  }
}

export async function saveMemberPin(_memberId: string, pin: string) {
  await updateMemberPin(pin);
}

export async function logoutCurrentMember() {
  const { error } = await getSupabaseClient().auth.signOut();
  assertNoError(error);
}

function mapMemberInput(input: Partial<Member>) {
  return {
    ...(input.name !== undefined ? { full_name: input.name } : {}),
    ...(input.regNo !== undefined ? { registration_number: input.regNo } : {}),
    ...(input.email !== undefined ? { email: input.email || null } : {}),
    ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
    ...(input.whatsappNotifications !== undefined
      ? { whatsapp_notifications: input.whatsappNotifications }
      : {}),
    ...(input.province !== undefined ? { province: input.province } : {}),
    ...(input.category !== undefined ? { registration_category: input.category } : {}),
    ...(input.status !== undefined ? { membership_status: input.status.toLowerCase() } : {}),
    ...(input.subscription !== undefined
      ? { subscription_status: input.subscription.toLowerCase().replaceAll(" ", "_") }
      : {}),
    ...(input.paidUntil !== undefined ? { paid_until: input.paidUntil || null } : {}),
    ...(input.registeredOn !== undefined ? { registered_on: input.registeredOn } : {}),
    ...(input.address !== undefined ? { address: input.address || null } : {}),
    ...(input.idNumber !== undefined ? { national_id: input.idNumber || null } : {}),
    ...(input.photo !== undefined ? { photo_path: input.photo || null } : {}),
  };
}

export async function updateMember(id: string, patch: Partial<Member>) {
  return mutate(async () => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from("members").update(mapMemberInput(patch)).eq("id", id);
    assertNoError(error);
    if (patch.qualifications) {
      const { error: deleteError } = await supabase
        .from("member_qualifications")
        .delete()
        .eq("member_id", id);
      assertNoError(deleteError);
      if (patch.qualifications.length) {
        const { error: insertError } = await supabase
          .from("member_qualifications")
          .insert(
            patch.qualifications.map((qualification, position) => ({
              member_id: id,
              qualification,
              position,
            })),
          );
        assertNoError(insertError);
      }
    }
  });
}

export async function saveMember(
  input: Omit<Member, "id" | "whatsappNotifications"> & {
    id?: string;
    whatsappNotifications?: boolean;
  },
) {
  return mutate(async () => {
    const supabase = getSupabaseClient();
    let id = input.id;
    if (id) {
      const { error } = await supabase.from("members").update(mapMemberInput(input)).eq("id", id);
      assertNoError(error);
    } else {
      const { data, error } = await supabase
        .from("members")
        .insert(mapMemberInput(input))
        .select("id")
        .single();
      assertNoError(error);
      if (!data) throw new Error("Unable to create the member record.");
      id = data.id;
    }
    const { error: deleteError } = await supabase
      .from("member_qualifications")
      .delete()
      .eq("member_id", id);
    assertNoError(deleteError);
    if (input.qualifications.length) {
      const { error } = await supabase
        .from("member_qualifications")
        .insert(
          input.qualifications.map((qualification, position) => ({
            member_id: id,
            qualification,
            position,
          })),
        );
      assertNoError(error);
    }
  });
}

export async function deleteMember(id: string): Promise<string | null> {
  assertAdmin();
  const supabase = getSupabaseClient();
  const [
    { data: member, error: memberError },
    { data: practices, error: practicesError },
    { data: posts, error: postsError },
  ] = await Promise.all([
    supabase.from("members").select("photo_path").eq("id", id).maybeSingle(),
    supabase.from("practices").select("id").eq("member_id", id),
    supabase.from("posts").select("image_path").eq("author_member_id", id),
  ]);
  assertNoError(memberError);
  assertNoError(practicesError);
  assertNoError(postsError);

  const { data: documents, error: documentsError } = practices?.length
    ? await supabase
        .from("practice_documents")
        .select("storage_path")
        .in(
          "practice_id",
          practices.map((practice: Row) => practice.id),
        )
    : { data: [], error: null };
  assertNoError(documentsError);

  await mutate(async () => {
    const { error } = await supabase.rpc("admin_delete_member", { p_member_id: id });
    assertNoError(error);
  });

  const memberFiles = [
    ...(member?.photo_path ? [member.photo_path] : []),
    ...(documents ?? []).map((document: Row) => document.storage_path),
  ];
  const postImages = (posts ?? [])
    .map((post: Row) => post.image_path)
    .filter((path: string | null): path is string => Boolean(path));
  const cleanupTasks = [];
  if (memberFiles.length) {
    cleanupTasks.push(supabase.storage.from("member-files").remove(memberFiles));
  }
  if (postImages.length) {
    cleanupTasks.push(supabase.storage.from("community-posts").remove(postImages));
  }
  const cleanupResults = await Promise.all(cleanupTasks);
  const cleanupErrors = cleanupResults.flatMap((result) =>
    result.error ? [result.error.message] : [],
  );
  return cleanupErrors.length
    ? `The member and linked records were deleted, but uploaded files could not all be removed: ${cleanupErrors.join("; ")}`
    : null;
}

export async function deleteMemberSubscription(memberId: string) {
  assertAdmin();
  return mutate(async () => {
    const { error } = await getSupabaseClient().rpc("admin_clear_member_subscriptions", {
      p_member_id: memberId,
    });
    assertNoError(error);
  });
}

export async function deletePayment(id: string) {
  assertAdmin();
  return mutate(async () => {
    const { error } = await getSupabaseClient().from("payments").delete().eq("id", id);
    assertNoError(error);
  });
}

export async function deletePaymentProduct(id: string) {
  assertAdmin();
  return mutate(async () => {
    const { error } = await getSupabaseClient().from("payment_products").delete().eq("id", id);
    assertNoError(error);
  });
}

export async function savePractice(
  practice: Omit<Practice, "id" | "memberId" | "memberName" | "status" | "submitted"> & {
    id?: string;
    uploads?: File[];
  },
) {
  return mutate(async () => {
    const supabase = getSupabaseClient();
    const input = {
      name: practice.name,
      address: practice.address,
      city: practice.city,
      phone: practice.phone,
      email: practice.email,
      category: practice.category,
      services: practice.services,
      location: practice.location || null,
      status: "pending_review",
    };
    const query = practice.id
      ? supabase.from("practices").update(input).eq("id", practice.id).select("id").single()
      : supabase
          .from("practices")
          .insert({ ...input, member_id: state.currentMemberId })
          .select("id")
          .single();
    const { data, error } = await query;
    assertNoError(error);
    if (!data) throw new Error("Unable to save the practice record.");
    for (const file of practice.uploads ?? []) {
      const path = `${state.currentMemberId}/practices/${data.id}/${crypto.randomUUID()}-${file.name}`;
      const { data: uploaded, error: uploadError } = await supabase.storage
        .from("member-files")
        .upload(path, file, { contentType: file.type });
      assertNoError(uploadError);
      if (!uploaded) throw new Error("Unable to upload the practice document.");
      const { error: documentError } = await supabase.from("practice_documents").insert({
        practice_id: data.id,
        storage_path: uploaded.path,
        file_name: file.name,
        content_type: file.type,
        size_bytes: file.size,
      });
      assertNoError(documentError);
    }
  });
}

export async function deletePractice(id: string): Promise<string | null> {
  assertAdmin();
  const supabase = getSupabaseClient();
  const { data: documents, error: documentsError } = await supabase
    .from("practice_documents")
    .select("storage_path")
    .eq("practice_id", id);
  assertNoError(documentsError);

  await mutate(async () => {
    const { error } = await supabase.from("practices").delete().eq("id", id);
    assertNoError(error);
  });

  const paths = (documents ?? []).map((document: Row) => document.storage_path);
  if (paths.length) {
    const { error } = await supabase.storage.from("member-files").remove(paths);
    if (error) {
      return `The practice was deleted, but its uploaded documents could not be removed: ${error.message}`;
    }
  }
  return null;
}

export async function addPost(
  input: { title: string; body: string; category: PostCategory; image?: File },
  official = false,
) {
  return mutate(async () => {
    const supabase = getSupabaseClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    assertNoError(userError);
    if (!userData.user) throw new Error("Sign in again before posting.");
    let imagePath: string | undefined;
    if (input.image) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(input.image.type)) {
        throw new Error("Choose a JPG, PNG, or WebP image.");
      }
      if (input.image.size > 5 * 1024 * 1024) {
        throw new Error("Post images must be 5 MB or smaller.");
      }
      imagePath = `${state.currentMemberId}/posts/${crypto.randomUUID()}-${input.image.name}`;
      const { error: uploadError } = await supabase.storage
        .from("community-posts")
        .upload(imagePath, input.image, { contentType: input.image.type });
      assertNoError(uploadError);
    }
    const { error } = await supabase.from("posts").insert({
      author_user_id: userData.user.id,
      author_member_id: state.currentMemberId || null,
      category: input.category,
      title: input.title,
      body: input.body,
      ...(imagePath ? { image_path: imagePath } : {}),
      is_official: official,
    });
    assertNoError(error);
  });
}

export async function toggleLike(id: string) {
  return mutate(async () => {
    const supabase = getSupabaseClient();
    const post = state.posts.find((item) => item.id === id);
    if (!post) throw new Error("This post is no longer available.");
    if (post.liked) {
      const { error } = await supabase
        .from("post_reactions")
        .delete()
        .eq("post_id", id)
        .eq("member_id", state.currentMemberId);
      assertNoError(error);
      const { error: countError } = await supabase
        .from("posts")
        .update({ likes_count: Math.max(0, post.likes - 1) })
        .eq("id", id);
      assertNoError(countError);
    } else {
      const { error } = await supabase
        .from("post_reactions")
        .insert({ post_id: id, member_id: state.currentMemberId });
      assertNoError(error);
      const { error: countError } = await supabase
        .from("posts")
        .update({ likes_count: post.likes + 1 })
        .eq("id", id);
      assertNoError(countError);
    }
  });
}

export async function toggleBookmark(id: string) {
  return mutate(async () => {
    const supabase = getSupabaseClient();
    const post = state.posts.find((item) => item.id === id);
    if (!post) throw new Error("This post is no longer available.");
    const query = post.bookmarked
      ? supabase
          .from("post_bookmarks")
          .delete()
          .eq("post_id", id)
          .eq("member_id", state.currentMemberId)
      : supabase.from("post_bookmarks").insert({ post_id: id, member_id: state.currentMemberId });
    const { error } = await query;
    assertNoError(error);
  });
}

export async function reportPost(id: string) {
  return mutate(async () => {
    const { error } = await getSupabaseClient()
      .from("post_reports")
      .upsert(
        { post_id: id, reporter_member_id: state.currentMemberId, status: "open" },
        { onConflict: "post_id,reporter_member_id" },
      );
    assertNoError(error);
  });
}

export async function togglePin(id: string) {
  const post =
    state.posts.find((item) => item.id === id) ?? state.adminPosts.find((item) => item.id === id);
  if (!post) throw new Error("This post is no longer available.");
  return mutate(async () => {
    const { error } = await getSupabaseClient()
      .from("posts")
      .update({ is_pinned: !post.pinned })
      .eq("id", id);
    assertNoError(error);
  });
}

export async function dismissReport(id: string) {
  return mutate(async () => {
    const { error } = await getSupabaseClient()
      .from("post_reports")
      .update({
        status: "dismissed",
        reviewed_at: new Date().toISOString(),
      })
      .eq("post_id", id)
      .eq("status", "open");
    assertNoError(error);
  });
}

export async function addComment(id: string, text: string) {
  const commentId = await mutate(async () => {
    const { data, error: userError } = await getSupabaseClient().auth.getUser();
    assertNoError(userError);
    if (!data.user) throw new Error("Sign in again before commenting.");
    const { data: comment, error } = await getSupabaseClient()
      .from("post_comments")
      .insert({
        post_id: id,
        author_user_id: data.user.id,
        author_member_id: state.currentMemberId,
        body: text,
      })
      .select("id")
      .single();
    assertNoError(error);
    if (!comment)
      throw new Error("Comment was posted, but its notification reference was unavailable.");
    return comment.id;
  });
  try {
    await sendCommunityEmailFromSession(commentId);
  } catch (cause) {
    throw new Error(
      `Comment was posted, but the post author's email notification failed: ${
        cause instanceof Error ? cause.message : "Email delivery failed."
      }`,
    );
  }
}

export async function removePost(id: string) {
  return mutate(async () => {
    const { data: post, error: postError } = await getSupabaseClient()
      .from("posts")
      .select("author_member_id")
      .eq("id", id)
      .single();
    assertNoError(postError);
    if (
      post?.author_member_id !== state.currentMemberId &&
      !["moderator", "registrar", "admin", "super_admin"].includes(state.role ?? "")
    ) {
      throw new Error("Only the post author or a Council moderator may remove this post.");
    }
    const { error } = await getSupabaseClient()
      .from("posts")
      .update({ status: "removed" })
      .eq("id", id);
    assertNoError(error);
  });
}

export async function deletePost(id: string): Promise<string | null> {
  assertAdmin();
  const supabase = getSupabaseClient();
  const { data: post, error: postError } = await supabase
    .from("posts")
    .select("image_path")
    .eq("id", id)
    .maybeSingle();
  assertNoError(postError);
  if (!post) throw new Error("This post is no longer available.");

  await mutate(async () => {
    const { error } = await supabase.from("posts").delete().eq("id", id);
    assertNoError(error);
  });

  if (post.image_path) {
    const { error } = await supabase.storage.from("community-posts").remove([post.image_path]);
    if (error) {
      return `The post was deleted, but its uploaded image could not be removed: ${error.message}`;
    }
  }
  return null;
}

export async function markRead(id: string) {
  return mutate(async () => {
    const { error } = await getSupabaseClient()
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id);
    assertNoError(error);
  });
}

export async function markAllRead() {
  return mutate(async () => {
    const { error } = await getSupabaseClient()
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("member_id", state.currentMemberId)
      .is("read_at", null);
    assertNoError(error);
  });
}

export async function recordManualMemberPayment(input: {
  memberId: string;
  amount: number;
  method: string;
  periodStart: string;
  periodEnd: string;
  paidAt: string;
  proofFile?: File;
}) {
  const proofTypes: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  const proofExtension = input.proofFile ? proofTypes[input.proofFile.type] : undefined;
  if (input.proofFile && !proofExtension) {
    throw new Error("Attach a PDF, JPEG, PNG, or WebP proof of payment.");
  }
  if (input.proofFile && input.proofFile.size > 5 * 1024 * 1024) {
    throw new Error("Proof of payment must be 5 MB or smaller.");
  }

  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc("record_manual_member_payment", {
    p_member_id: input.memberId,
    p_amount: input.amount,
    p_method: input.method,
    p_period_start: input.periodStart,
    p_period_end: input.periodEnd,
    p_paid_at: input.paidAt,
  });
  assertNoError(error);
  if (!data) throw new Error("The manual payment could not be recorded.");
  const row = Array.isArray(data) ? data[0] : data;
  const paymentId = row.payment_id as string;
  let proofError: string | undefined;
  if (input.proofFile && proofExtension) {
    const path = `${input.memberId}/payments/${paymentId}/proof-${crypto.randomUUID()}.${proofExtension}`;
    try {
      const proofPath = await uploadMemberFile(input.proofFile, path);
      const { error: updateError } = await supabase
        .from("payments")
        .update({ proof_path: proofPath })
        .eq("id", paymentId);
      if (updateError) {
        const { error: cleanupError } = await supabase.storage
          .from("member-files")
          .remove([proofPath]);
        proofError = cleanupError
          ? `Payment was recorded, but its proof could not be linked or cleaned up: ${updateError.message}; ${cleanupError.message}`
          : `Payment was recorded, but its proof could not be linked: ${updateError.message}`;
      }
    } catch (cause) {
      proofError = `Payment was recorded, but proof upload failed: ${
        cause instanceof Error ? cause.message : "Unable to upload the proof file."
      }`;
    }
  }
  let notificationError: string | undefined;
  try {
    await sendPaymentEmailFromSession(paymentId);
  } catch (cause) {
    notificationError =
      cause instanceof Error ? cause.message : "Email/SMS delivery failed.";
  }
  await refreshStore();
  return {
    paymentId,
    reference: row.payment_reference as string,
    notificationError,
    proofError,
  };
}

export async function setPaymentStatus(id: string, status: PaymentStatus) {
  const payment = state.payments.find((item) => item.id === id);
  if (!payment) throw new Error("This payment is no longer available.");
  if (payment.provider === "paynow") {
    throw new Error("Paynow payment status can only be confirmed by a verified Paynow response.");
  }
  await mutate(async () => {
    const { error } = await getSupabaseClient()
      .from("payments")
      .update({
        status: status.toLowerCase(),
        paid_at: status === "Paid" ? new Date().toISOString() : null,
      })
      .eq("id", id);
    assertNoError(error);
  });
  if (status === "Paid" && payment.status !== "Paid") {
    try {
      await sendPaymentEmailFromSession(id);
    } catch (cause) {
      throw new Error(
        `Payment was marked paid, but the receipt email failed: ${
          cause instanceof Error ? cause.message : "Email delivery failed."
        }`,
      );
    }
  }
}

export async function startPaynowPayment(
  productId?: string,
  method: "ecocash" | "innbucks" | "card" = "ecocash",
  testScenario?: PaynowTestScenario,
) {
  const { data, error } = await getSupabaseClient().auth.getSession();
  assertNoError(error);
  if (!data.session) throw new Error("Sign in again before making a payment.");
  return initiatePaynowPayment({
    data: { accessToken: data.session.access_token, productId, method, testScenario },
  });
}

export async function refreshPaynowPaymentStatus(paymentId: string) {
  const { data, error } = await getSupabaseClient().auth.getSession();
  assertNoError(error);
  if (!data.session) throw new Error("Sign in again before checking a payment.");
  const result = await refreshPaynowPayment({
    data: { accessToken: data.session.access_token, paymentId },
  });
  await refreshStore();
  return result.status;
}

export async function setPracticeStatus(id: string, status: PracticeStatus, note?: string) {
  await mutate(async () => {
    const dbStatus =
      status === "Requires Additional Information"
        ? "requires_information"
        : status.toLowerCase().replaceAll(" ", "_");
    const { error } = await getSupabaseClient()
      .from("practices")
      .update({
        status: dbStatus,
        review_note: note ?? null,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);
    assertNoError(error);
  });
  try {
    return await sendPracticeEmailFromSession(id);
  } catch (cause) {
    throw new Error(
      `Practice status was updated, but its email notification failed: ${
        cause instanceof Error ? cause.message : "Email delivery failed."
      }`,
    );
  }
}

const categoryMap: Record<string, NotificationCategory> = {
  "Council Announcements": "Council",
  "Subscription Reminders": "Payments",
  "Payment Notifications": "Payments",
  "Practice Updates": "Practices",
  "Professional Notices": "Council",
  "Community Announcements": "Community",
};

function dbCategory(value: string): "council" | "payments" | "community" | "practices" {
  const category = categoryMap[value] ?? "Council";
  switch (category) {
    case "Payments":
      return "payments";
    case "Community":
      return "community";
    case "Practices":
      return "practices";
    default:
      return "council";
  }
}

function dbRecipientGroup(
  value: string,
): "all_members" | "active_members" | "outstanding_subscriptions" | "selected_members" {
  if (value === "Active members") return "active_members";
  if (value === "Members with outstanding subscriptions") return "outstanding_subscriptions";
  if (value === "Selected members") return "selected_members";
  return "all_members";
}

export async function publishNotification(input: {
  title: string;
  body: string;
  category: string;
  recipients: string;
  whatsapp: boolean;
  memberIds?: string[];
}) {
  return mutate(async () => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc("create_notification_campaign", {
      p_title: input.title,
      p_body: input.body,
      p_category: dbCategory(input.category),
      p_recipient_group: dbRecipientGroup(input.recipients),
      p_member_ids: input.memberIds ?? [],
    });
    assertNoError(error);
  });
}

export async function deleteNotificationCampaign(id: string) {
  assertAdmin();
  return mutate(async () => {
    const { error } = await getSupabaseClient()
      .from("notification_campaigns")
      .delete()
      .eq("id", id);
    assertNoError(error);
  });
}

export async function getNotificationCampaignMemberIds(id: string) {
  const { data, error } = await getSupabaseClient()
    .from("notification_deliveries")
    .select("member_id")
    .eq("campaign_id", id);
  assertNoError(error);
  return [...new Set((data ?? []).map((row: Row) => row.member_id).filter(Boolean))];
}

export async function sendRenewalReminders(memberIds: string[]) {
  const title = "Subscription Renewal Reminder";
  const body = `Your annual CVSZ subscription of ${money(state.settings.annualFee)} is due. Please renew to remain on the register.`;
  const [inAppResult, emailResult] = await Promise.allSettled([
    publishNotification({
      title,
      body,
      category: "Subscription Reminders",
      recipients: "Selected members",
      whatsapp: false,
      memberIds,
    }),
    sendEmailFromSession({
      title,
      body,
      category: "payments",
      recipients: "selected_members",
      memberIds,
    }),
  ]);
  if (inAppResult.status === "rejected" && emailResult.status === "rejected") {
    throw new Error(
      `In-app and email renewal reminders failed: ${inAppResult.reason instanceof Error ? inAppResult.reason.message : "In-app delivery failed."}; ${emailResult.reason instanceof Error ? emailResult.reason.message : "Email delivery failed."}`,
    );
  }
  if (inAppResult.status === "rejected") {
    const email = emailResult.value;
    throw new Error(
      `Email renewal reminders processed (${email.sent} accepted, ${email.failed} failed, ${email.skipped} skipped), but in-app reminders failed: ${
        inAppResult.reason instanceof Error ? inAppResult.reason.message : "In-app delivery failed."
      }`,
    );
  }
  if (emailResult.status === "rejected") {
    throw new Error(
      `In-app reminders were created, but the email campaign failed: ${
        emailResult.reason instanceof Error ? emailResult.reason.message : "Email delivery failed."
      }`,
    );
  }
  return emailResult.value;
}

export async function publishSmsCampaign(input: {
  title: string;
  body: string;
  category: string;
  recipients: string;
  memberIds: string[];
}) {
  const { data, error } = await getSupabaseClient().auth.getSession();
  assertNoError(error);
  if (!data.session) throw new Error("Sign in again before sending SMS.");
  const smsPromise = sendSmsNotification({
    data: {
      accessToken: data.session.access_token,
      title: input.title,
      body: input.body,
      category: dbCategory(input.category),
      recipients: dbRecipientGroup(input.recipients),
      memberIds: input.memberIds,
    },
  });
  return smsPromise;
}

export async function publishGazette(year: number, _count: number) {
  const { error } = await getSupabaseClient().rpc("publish_gazette", { p_year: year });
  assertNoError(error);
  await refreshStore();
}

export async function deleteGazette(year: number) {
  assertAdmin();
  return mutate(async () => {
    const { error } = await getSupabaseClient().from("gazettes").delete().eq("year", year);
    assertNoError(error);
  });
}

export async function updateSettings(patch: Partial<Settings>) {
  return mutate(async () => {
    const supabase = getSupabaseClient();
    const settingsPatch: Row = {
      ...(patch.councilName !== undefined ? { council_name: patch.councilName } : {}),
      ...(patch.councilEmail !== undefined ? { council_email: patch.councilEmail } : {}),
      ...(patch.councilPhone !== undefined ? { council_phone: patch.councilPhone } : {}),
      ...(patch.councilAddress !== undefined ? { council_address: patch.councilAddress } : {}),
      ...(patch.annualFee !== undefined ? { annual_fee: patch.annualFee } : {}),
      ...(patch.lateFee !== undefined ? { late_fee: patch.lateFee } : {}),
      ...(patch.periodStart !== undefined ? { period_start: patch.periodStart } : {}),
      ...(patch.periodEnd !== undefined ? { period_end: patch.periodEnd } : {}),
      ...(patch.gracePeriodDays !== undefined ? { grace_period_days: patch.gracePeriodDays } : {}),
      ...(patch.emailNotifications !== undefined
        ? { email_notifications: patch.emailNotifications }
        : {}),
      ...(patch.whatsappNotifications !== undefined
        ? { whatsapp_notifications: patch.whatsappNotifications }
        : {}),
      ...(patch.reminderDaysBefore !== undefined
        ? { reminder_days_before: patch.reminderDaysBefore }
        : {}),
    };
    if (Object.keys(settingsPatch).length) {
      const { error } = await supabase.from("app_settings").update(settingsPatch).eq("id", true);
      assertNoError(error);
    }
    for (const [table, desired] of [
      ["registration_categories", patch.categories],
      ["community_categories", patch.communityCategories],
    ] as const) {
      if (!desired) continue;
      const { data, error } = await supabase.from(table).select("name");
      assertNoError(error);
      const existing = new Set((data ?? []).map((row) => row.name));
      const requested = new Set(desired);
      const deletions = [...existing].filter((name) => !requested.has(name));
      if (deletions.length) {
        const { error: deleteError } = await supabase.from(table).delete().in("name", deletions);
        assertNoError(deleteError);
      }
      const additions = desired.filter((name) => !existing.has(name));
      if (additions.length) {
        const { error: insertError } = await supabase
          .from(table)
          .insert(additions.map((name, position) => ({ name, position, active: true })));
        assertNoError(insertError);
      }
    }
  });
}

export async function savePaymentProduct(input: Omit<PaymentProduct, "id" | "active">) {
  return mutate(async () => {
    const { error } = await getSupabaseClient().from("payment_products").insert({
      name: input.name.trim(),
      description: input.description.trim(),
      amount: input.amount,
    });
    assertNoError(error);
  });
}

export async function setPaymentProductActive(id: string, active: boolean) {
  return mutate(async () => {
    const { error } = await getSupabaseClient()
      .from("payment_products")
      .update({ active })
      .eq("id", id);
    assertNoError(error);
  });
}

export async function uploadMemberFile(file: File | Blob, path: string) {
  const { data, error } = await getSupabaseClient()
    .storage.from("member-files")
    .upload(path, file, {
      upsert: true,
      contentType: file.type,
    });
  assertNoError(error);
  if (!data) throw new Error("The file upload did not return a storage path.");
  return data.path;
}

export async function signedMemberFileUrl(path: string) {
  const { data, error } = await getSupabaseClient()
    .storage.from("member-files")
    .createSignedUrl(path, 3600);
  assertNoError(error);
  if (!data) throw new Error("Unable to create a file link.");
  return data.signedUrl;
}

export function currentMemberId() {
  return state.currentMemberId;
}
