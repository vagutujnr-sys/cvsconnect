import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { getSupabaseClient } from "@/lib/supabase";

const requestSchema = z.object({ accessToken: z.string().min(1) });

export const loadIntegrationStatus = createServerFn({ method: "POST" })
  .validator(requestSchema)
  .handler(async ({ data }) => {
    const { getStaffIntegrationStatus } = await import("./integrations.server");
    return getStaffIntegrationStatus(data.accessToken);
  });

export async function getIntegrationConfigurationStatus() {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in again to check integration settings.");
  return loadIntegrationStatus({ data: { accessToken: data.session.access_token } });
}
