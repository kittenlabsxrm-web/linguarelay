import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildConversationRelayTwiml,
  buildDynamicHints,
  buildInboundPinGatherTwiml,
  buildLocalizedGreeting,
  buildRepeatRequestPhrase,
  getSttConfigForLanguage,
  getVoiceForLanguage,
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
  assert.match(xml, /welcomeGreetingInterruptible="any"/);
  assert.match(xml, /interruptible="any"/);
  assert.match(xml, /turnDetection="false"/);
  assert.match(xml, /speechTimeout="700"/);
  assert.match(xml, /ttsProvider="ElevenLabs"/);
  assert.match(xml, /21m00Tcm4TlvDq8ikWAM-flash_v2_5/);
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

test("buildLocalizedGreeting produces native AI-disclosed greetings for all 12 languages", () => {
  assert.match(buildLocalizedGreeting("zh-CN", "Yefan", "预约", "initial"), /AI助手/);
  assert.match(buildLocalizedGreeting("zh-TW", "Yefan", "預約", "initial"), /AI助理/);
  assert.match(buildLocalizedGreeting("ja-JP", "Yefan", "予約", "initial"), /AIアシスタント/);
  assert.match(buildLocalizedGreeting("ko-KR", "Yefan", "예약", "initial"), /AI 비서/);
  assert.match(buildLocalizedGreeting("es-US", "Yefan", "cita", "initial"), /asistente de IA/i);
  assert.match(buildLocalizedGreeting("fr-FR", "Yefan", "rdv", "initial"), /assistant IA/i);
  assert.match(buildLocalizedGreeting("de-DE", "Yefan", "Termin", "initial"), /KI-Assistent/i);
  assert.match(buildLocalizedGreeting("it-IT", "Yefan", "appuntamento", "initial"), /assistente IA/i);
  assert.match(buildLocalizedGreeting("pt-BR", "Yefan", "reserva", "initial"), /assistente de IA/i);
  assert.match(buildLocalizedGreeting("hi-IN", "Yefan", "बुकिंग", "initial"), /AI सहायक/);
  assert.match(buildLocalizedGreeting("vi-VN", "Yefan", "lịch hẹn", "initial"), /trợ lý AI/i);
  assert.match(buildLocalizedGreeting("en-US", "Yefan", "booking", "initial"), /AI assistant/i);
});

test("STT config routes Nova-3 vs Nova-2, omits hints on non-English calls, and localizes repeat requests", () => {
  const en = getSttConfigForLanguage("en-US", true);
  assert.equal(en.transcriptionProvider, "deepgram");
  assert.equal(en.speechModel, "nova-3-general");
  assert.equal(en.transcriptionLanguage, "multi");
  const ja = getSttConfigForLanguage("ja-JP", true);
  assert.equal(ja.transcriptionProvider, "deepgram");
  assert.equal(ja.speechModel, "nova-2-general");
  assert.equal(ja.transcriptionLanguage, "ja-JP");
  const zh = getSttConfigForLanguage("zh-CN", true);
  assert.equal(zh.transcriptionProvider, "deepgram");
  assert.equal(zh.speechModel, "nova-3-general");
  assert.equal(zh.transcriptionLanguage, "zh-CN");
  const zhTw = getSttConfigForLanguage("zh-TW", true);
  assert.equal(zhTw.transcriptionProvider, "deepgram");
  assert.equal(zhTw.speechModel, "nova-3-general");
  assert.equal(zhTw.transcriptionLanguage, "zh-TW");

  const zhXml = buildConversationRelayTwiml({
    wsUrl: "wss://example.workers.dev/ws/twilio/task_zh",
    actionUrl: "https://example.workers.dev/twilio/status?taskId=task_zh",
    welcomeGreeting: "你好！",
    language: "zh-CN",
  });
  assert.match(zhXml, /transcriptionProvider="deepgram"/);
  assert.match(zhXml, /speechModel="nova-3-general"/);
  assert.match(zhXml, /transcriptionLanguage="zh-CN"/);
  assert.match(zhXml, /ttsProvider="Google"/);
  assert.match(zhXml, /voice="cmn-CN-Chirp3-HD-Aoede"/);
  assert.match(zhXml, /turnDetection="false"/);
  assert.match(zhXml, /speechTimeout="700"/);
  assert.doesNotMatch(zhXml, /hints=/);
  assert.doesNotMatch(zhXml, /<Start>/);
  assert.doesNotMatch(zhXml, /<Recording/);

  const hints = buildDynamicHints({
    businessName: "Paws & Suds",
    requesterName: "Yefan",
    budgetCapUsd: 80,
    slotLabels: ["Large Dog Accepted"],
  });
  assert.match(hints, /Paws & Suds/);
  assert.match(hints, /\$80/);

  const zhHints = buildDynamicHints({
    language: "zh-CN",
    title: "Dog Bath & Grooming Appointment",
    businessName: "Paws & Suds Grooming",
    budgetCapUsd: 80,
  });
  assert.equal(zhHints, "");

  assert.match(buildRepeatRequestPhrase("zh-CN"), /再说一遍/);
  assert.match(buildRepeatRequestPhrase("ja-JP"), /もう一度/);
});

test("getVoiceForLanguage uses native ElevenLabs EN and Chirp3-HD non-English voices", () => {
  assert.deepEqual(getVoiceForLanguage("en-US"), {
    ttsProvider: "ElevenLabs",
    voice: "21m00Tcm4TlvDq8ikWAM-flash_v2_5",
  });
  assert.deepEqual(getVoiceForLanguage("zh-CN"), {
    ttsProvider: "Google",
    voice: "cmn-CN-Chirp3-HD-Aoede",
  });
  assert.deepEqual(getVoiceForLanguage("zh-TW"), {
    ttsProvider: "Google",
    voice: "cmn-TW-Wavenet-A",
  });
  const zhGreeting = buildLocalizedGreeting(
    "zh-CN",
    "Yefan",
    "Dog Bath & Grooming Appointment",
    "paired"
  );
  assert.match(zhGreeting, /狗狗洗澡美容预约/);
  assert.doesNotMatch(zhGreeting, /Dog Bath & Grooming Appointment/);
});

test("buildConversationRelayTwiml emits dual-channel Start Recording block when configured", () => {
  const xml = buildConversationRelayTwiml({
    wsUrl: "wss://example.workers.dev/ws/twilio/task_1",
    actionUrl: "https://example.workers.dev/twilio/status?taskId=task_1",
    recordingStatusCallbackUrl:
      "https://example.workers.dev/twilio/recording?taskId=task_1&legId=leg_1",
    welcomeGreeting: "Hi there!",
    language: "en-US",
  });
  assert.match(xml, /<Start>/);
  assert.match(xml, /<Recording channels="dual"/);
  assert.match(xml, /recordingStatusCallback="https:\/\/example\.workers\.dev\/twilio\/recording\?taskId=task_1&amp;legId=leg_1"/);
  assert.match(xml, /recordingStatusCallbackEvent="completed"/);
  assert.ok(xml.indexOf("<Start>") < xml.indexOf("<Connect"), "Recording must start before Connect");
});
