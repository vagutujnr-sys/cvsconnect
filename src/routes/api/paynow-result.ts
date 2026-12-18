import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/paynow-result")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const form = await request.formData();
          const body = new URLSearchParams();
          for (const [key, value] of form.entries()) {
            if (typeof value === "string") body.append(key, value);
          }

          const { handlePaynowResult } = await import("@/lib/paynow.server");
          await handlePaynowResult(body);
          return new Response("OK", { status: 200 });
        } catch (cause) {
          console.error("Paynow result could not be verified.", cause);
          return new Response("Invalid Paynow result.", { status: 400 });
        }
      },
    },
  },
});
