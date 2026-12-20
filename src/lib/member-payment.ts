const MEMBER_UNPAID_PAYMENT_VISIBILITY_MS = 24 * 60 * 60 * 1000;

export const PAYNOW_TEST_SCENARIOS = {
  success: { phone: "0771111111", label: "Faked success (~5 seconds)" },
  delayed_success: { phone: "0772222222", label: "Delayed success (~30 seconds)" },
  user_cancelled: { phone: "0773333333", label: "User cancelled (~30 seconds)" },
  insufficient_balance: { phone: "0774444444", label: "Insufficient balance" },
} as const;

export type PaynowTestScenario = keyof typeof PAYNOW_TEST_SCENARIOS;

export function isVisibleInMemberPaymentHistory(
  status: string,
  date: string,
  now = Date.now(),
) {
  if (status === "Paid" || status === "Refunded") return true;
  const createdAt = Date.parse(date);
  return !Number.isFinite(createdAt) || now < createdAt + MEMBER_UNPAID_PAYMENT_VISIBILITY_MS;
}

export function hasPaymentProfile(
  fullName: string | null | undefined,
  nationalId: string | null | undefined,
) {
  return Boolean(fullName?.trim() && nationalId?.trim());
}

export function isEcoCashPhoneNumber(phone: string | null | undefined) {
  const digits = phone?.replace(/\D/g, "") ?? "";
  const local = digits.startsWith("263") ? `0${digits.slice(3)}` : digits;
  return /^07[789]\d{7}$/.test(local);
}

export function isSavedPaymentEmail(email: string | null | undefined) {
  const value = email?.trim() ?? "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) && !value.toLowerCase().endsWith(".invalid");
}
