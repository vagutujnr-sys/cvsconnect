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
