import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { getSupabaseClient } from "@/lib/supabase";
import { refreshStore } from "@/lib/app-store";

const pinSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, "The admin PIN must contain exactly six digits."),
});

export const loginAdminPin = createServerFn({ method: "POST" })
  .validator(pinSchema)
  .handler(async ({ data }) => {
    const { signInWithAdminPin } = await import("./admin-auth.server");
    return signInWithAdminPin(data.pin);
  });

export async function startAdminSession(pin: string) {
  const session = await loginAdminPin({ data: { pin } });
  const { error } = await getSupabaseClient().auth.setSession({
    access_token: session.accessToken,
    refresh_token: session.refreshToken,
  });
  if (error) throw error;
  await refreshStore();
}
