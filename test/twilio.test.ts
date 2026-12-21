import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildConversationRelayTwiml,
  buildInboundPinGatherTwiml,
  isOutboundAllowed,
  isValidE164,
  verifyTwilioSignature,
} from "../src/twilio.js";
import type { Env } from "../src/types.js";

test("buildConversationRelayTwiml emits valid ConversationRelay XML with disclosure", () => {
  const xml = buildConversationRelayTwiml({
    wsUrl: "wss://example.workers.dev/ws/twilio/task_1",
    actionUrl: "https://example.workers.dev/twilio/status?taskId=task_1",
    welcomeGreeting: "Hello, this is an AI assistant calling for Alex.",
    language: "en-US",
    customParameters: { taskId: "task_1" },
  });
  assert.match(xml, /<ConversationRelay/);
  assert.match(xml, /interruptible="any"/);
  assert.match(xml, /AI assistant/);
  assert.match(xml, /<Parameter name="taskId" value="task_1" \/>/);
});

test("outbound allowlist blocks unapproved or malformed phone numbers", () => {
  assert.equal(isValidE164("+14155550123"), true);
  assert.equal(isValidE164("415-555-0123"), false);

  const env = {
    ALLOWED_OUTBOUND_NUMBERS: "+14155550123",
  } as Env;
  assert.equal(isOutboundAllowed("+14155550123", env).ok, true);
  assert.equal(isOutboundAllowed("+14155559999", env).ok, false);
});

test("verifyTwilioSignature validates authentic HMAC-SHA1 signatures and rejects tampering", async () => {
  const authToken = "test_auth_token_12345";
  const url = "https://example.workers.dev/twilio/voice?taskId=t1";
  const params = { CallSid: "CA123", From: "+14155550100" };

  // Compute expected signature matching Twilio spec
  const data = url + "CallSidCA123From+14155550100";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(authToken),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
  const b64 = btoa(String.fromCharCode(...sig));

  assert.equal(await verifyTwilioSignature(authToken, b64, url, params), true);
  assert.equal(await verifyTwilioSignature(authToken, b64, url, { ...params, From: "+1000" }), false);
});

test("buildInboundPinGatherTwiml gathers 4-digit pairing code and OPEN_DEMO_MODE allows US/CA only", () => {
  const xml = buildInboundPinGatherTwiml("https://example.workers.dev/twilio/pair");
  assert.match(xml, /<Gather numDigits="4"/);
  assert.match(xml, /pairing code/i);

  const openEnv = { OPEN_DEMO_MODE: "true" } as Env;
  assert.equal(isOutboundAllowed("+14155550123", openEnv).ok, true);
  assert.equal(isOutboundAllowed("+442071234567", openEnv).ok, false);
});
