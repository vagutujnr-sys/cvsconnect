import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

export function getSupabaseClient() {
  if (client) return client;

  const url = import.meta.env["VITE_SUPABASE_URL"];
  const anonKey = import.meta.env["VITE_SUPABASE_ANON_KEY"];
  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
    );
  }

  client = createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  return client;
}

function memberPhoneDigits(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7) throw new Error("Enter a valid mobile number.");
  return digits;
}

export function memberLoginEmail(phone: string) {
  return `${memberPhoneDigits(phone)}@cvsz.member.invalid`;
}

export function legacyMemberLoginEmail(phone: string) {
  return `member-${memberPhoneDigits(phone)}@accounts.cvsz.invalid`;
}
