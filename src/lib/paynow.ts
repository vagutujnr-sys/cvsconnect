import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";

const requestSchema = z.object({
  accessToken: z.string().min(1),
  productId: z.string().uuid().optional(),
  paymentId: z.string().uuid().optional(),
  method: z.enum(["ecocash", "innbucks", "card"]).optional(),
});

export const initiatePaynowPayment = createServerFn({ method: "POST" })
  .validator(requestSchema)
  .handler(async ({ data }) => {
    const { initiatePayment } = await import("./paynow.server");
    return initiatePayment(data.accessToken, data.productId, data.method);
  });

export const refreshPaynowPayment = createServerFn({ method: "POST" })
  .validator(requestSchema.extend({ paymentId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const { refreshPayment } = await import("./paynow.server");
    return refreshPayment(data.accessToken, data.paymentId);
  });
