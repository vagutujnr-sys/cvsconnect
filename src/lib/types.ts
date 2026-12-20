export type MembershipStatus = "Active" | "Pending" | "Suspended" | "Lapsed";
export type SubscriptionStatus = "Paid" | "Outstanding" | "Overdue" | "Pending Renewal";
export type PaymentStatus = "Paid" | "Pending" | "Failed" | "Cancelled" | "Expired" | "Refunded";
export type PracticeStatus =
  | "Pending Review"
  | "Approved"
  | "Requires Additional Information"
  | "Rejected";
export type NotificationCategory = "Council" | "Payments" | "Community" | "Practices";
export type PostCategory =
  | "Clinical Discussions"
  | "Veterinary News"
  | "Research & Education"
  | "Events & Workshops"
  | "General Discussion"
  | "Council Updates";

export interface Member {
  id: string;
  name: string;
  regNo: string;
  email: string;
  phone: string;
  whatsappNotifications: boolean;
  province: string;
  category: string;
  status: MembershipStatus;
  subscription: SubscriptionStatus;
  paidUntil: string;
  registeredOn: string;
  qualifications: string[];
  address: string;
  idNumber: string;
  photo?: string;
}

export interface Payment {
  id: string;
  memberId: string;
  memberName: string;
  description: string;
  amount: number;
  date: string;
  reference: string;
  method: string;
  status: PaymentStatus;
  proof?: boolean;
  proofPath?: string;
  provider?: string;
}

export interface PaymentProduct {
  id: string;
  name: string;
  description: string;
  amount: number;
  active: boolean;
}

export interface Practice {
  id: string;
  memberId: string;
  memberName: string;
  name: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  category: string;
  services: string[];
  status: PracticeStatus;
  submitted: string;
  location: string;
  documents: string[];
  documentLinks?: { name: string; path: string }[];
  note?: string;
}

export interface Comment {
  id: string;
  author: string;
  authorPhoto?: string;
  authorVerified?: boolean;
  text: string;
  date: string;
}

export interface Post {
  id: string;
  author: string;
  authorId: string;
  authorPhoto?: string;
  authorRegNo?: string;
  authorVerified?: boolean;
  official: boolean;
  category: PostCategory;
  title: string;
  body: string;
  image?: string;
  likes: number;
  liked: boolean;
  bookmarked: boolean;
  comments: Comment[];
  date: string;
  pinned: boolean;
  reported: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  date: string;
  read: boolean;
}

export interface SentNotification {
  id: string;
  title: string;
  body: string;
  category: string;
  recipients: string;
  recipientGroup: string;
  date: string;
  email: boolean;
  whatsapp: boolean;
  sms: boolean;
}

export interface Gazette {
  year: number;
  status: "Published" | "Draft";
  publishedOn?: string;
  count: number;
}

export interface GazetteEntry {
  gazetteId: string;
  year: number;
  memberId: string | null;
  name: string;
  registrationNumber: string;
  category: string;
  province: string;
}

export interface Settings {
  councilName: string;
  councilEmail: string;
  councilPhone: string;
  councilAddress: string;
  annualFee: number;
  lateFee: number;
  periodStart: string;
  periodEnd: string;
  gracePeriodDays: number;
  categories: string[];
  communityCategories: string[];
  emailNotifications: boolean;
  whatsappNotifications: boolean;
  reminderDaysBefore: number;
  admins: { name: string; email: string; role: string }[];
}

export interface AppState {
  currentMemberId: string;
  members: Member[];
  payments: Payment[];
  paymentProducts: PaymentProduct[];
  practices: Practice[];
  posts: Post[];
  adminPosts: Post[];
  notifications: AppNotification[];
  sentNotifications: SentNotification[];
  gazettes: Gazette[];
  gazetteEntries: GazetteEntry[];
  settings: Settings;
  role: string | null;
  loading: boolean;
  error: string | null;
}
