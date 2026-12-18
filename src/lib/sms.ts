import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";

const requestSchema = z.object({
  accessToken: z.string().min(1),
  title: z.string().trim().min(3).max(80),
  body: z.string().trim().min(10).max(600),
  category: z.enum(["council", "payments", "community", "practices"]),
  recipients: z.enum([
    "all_members",
    "active_members",
    "outstanding_subscriptions",
    "selected_members",
  ]),
  memberIds: z.array(z.string().uuid()).max(1000),
});

export const sendSmsNotification = createServerFn({ method: "POST" })
  .validator(requestSchema)
  .handler(async ({ data }) => {
    const { publishSmsNotification } = await import("./sms.server");
    return publishSmsNotification(data);
  });
