import { randomBytes } from "node:crypto";
import { Webhook } from "svix";
import { afterEach, expect, it, vi } from "vitest";
import { readBoundedText } from "@/lib/server/bounded-json";
import { resendWebhookMaxBytes, verifyAndParseResendWebhook } from "@/lib/server/levytate-auth-email-delivery";

afterEach(() => vi.unstubAllEnvs());

it("verifies the original bounded UTF-8 body and rejects an edited copy", async () => {
  const secret = "whsec_" + randomBytes(32).toString("base64");
  vi.stubEnv("RESEND_WEBHOOK_SECRET", secret);
  const eventId = "msg_internal_release_test";
  const timestamp = new Date();
  const body = ' { "type": "email.delivered", "data": { "subject": "Café" } }\n';
  const headers = new Headers({
    "svix-id": eventId,
    "svix-timestamp": String(Math.floor(timestamp.getTime() / 1000)),
    "svix-signature": new Webhook(secret).sign(eventId, timestamp, body),
  });
  const request = new Request("https://example.invalid/", { method: "POST", headers, body });
  const raw = await readBoundedText(request, resendWebhookMaxBytes);
  expect(verifyAndParseResendWebhook(raw, headers)).toEqual({ providerEventId: eventId, payload: JSON.parse(body) });
  expect(() => verifyAndParseResendWebhook(raw.trim(), headers)).toThrow("Webhook signature is invalid");
});
