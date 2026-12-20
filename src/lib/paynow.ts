import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { getSupabaseClient } from "@/lib/supabase";

const paynowMethodSchema = z.enum(["ecocash", "innbucks", "card"]);
const paynowTestScenarioSchema = z.enum([
  "success",
  "delayed_success",
  "user_cancelled",
  "insufficient_balance",
]);

const requestSchema = z.object({
  accessToken: z.string().min(1),
  productId: z.string().uuid().optional(),
  paymentId: z.string().uuid().optional(),
  method: paynowMethodSchema.optional(),
  testScenario: paynowTestScenarioSchema.optional(),
});

export const initiatePaynowPayment = createServerFn({ method: "POST" })
  .validator(requestSchema)
  .handler(async ({ data }) => {
    const { initiatePayment } = await import("./paynow.server");
    return initiatePayment(data.accessToken, data.productId, data.method, data.testScenario);
  });

export const getPaynowTestMode = createServerFn({ method: "POST" })
  .validator(z.object({ accessToken: z.string().min(1) }))
  .handler(async ({ data }) => {
    const { getPaynowTestMode } = await import("./paynow.server");
    return getPaynowTestMode(data.accessToken);
  });

export const refreshPaynowPayment = createServerFn({ method: "POST" })
  .validator(requestSchema.extend({ paymentId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { refreshPayment } = await import("./paynow.server");
    return refreshPayment(data.accessToken, data.paymentId);
  });

export async function getPaynowTestModeFromSession() {
  const { data, error } = await getSupabaseClient().auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("Sign in again before checking Paynow settings.");
  return getPaynowTestMode({ data: { accessToken: data.session.access_token } });
}
