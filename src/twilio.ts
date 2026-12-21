import type { Env } from "./types";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function getVoiceForLanguage(language: string): { ttsProvider: string; voice: string } {
  switch (language) {
    case "zh-CN":
      return { ttsProvider: "google", voice: "cmn-CN-Wavenet-A" };
    case "ja-JP":
      return { ttsProvider: "google", voice: "ja-JP-Neural2-B" };
    case "es-US":
      return { ttsProvider: "google", voice: "es-US-Neural2-A" };
    case "ko-KR":
      return { ttsProvider: "google", voice: "ko-KR-Neural2-A" };
    default:
      return { ttsProvider: "google", voice: "en-US-Journey-F" };
  }
}

export interface ConversationRelayTwimlOptions {
  wsUrl: string;
  actionUrl: string;
  welcomeGreeting: string;
  language: string;
  hints?: string;
  customParameters?: Record<string, string>;
}

export function buildConversationRelayTwiml(opts: ConversationRelayTwimlOptions): string {
  const { ttsProvider, voice } = getVoiceForLanguage(opts.language);
  const params = Object.entries(opts.customParameters ?? {})
    .map(
      ([k, v]) =>
        `      <Parameter name="${escapeXml(k)}" value="${escapeXml(v)}" />`
    )
    .join("\n");

  const hintsAttr = opts.hints ? `\n      hints="${escapeXml(opts.hints)}"` : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect action="${escapeXml(opts.actionUrl)}">
    <ConversationRelay
      url="${escapeXml(opts.wsUrl)}"
      welcomeGreeting="${escapeXml(opts.welcomeGreeting)}"
      ttsProvider="${escapeXml(ttsProvider)}"
      voice="${escapeXml(voice)}"
      transcriptionProvider="deepgram"
      speechModel="nova-2-general"
      language="${escapeXml(opts.language)}"${hintsAttr}
      interruptible="any"
      preemptible="true"
      turnDetection="true"
      turnMinSilence="350"
      speechTimeout="2000">
${params}
    </ConversationRelay>
  </Connect>
</Response>`;
}

export function buildInboundPinGatherTwiml(actionUrl: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather numDigits="4" timeout="12" action="${escapeXml(actionUrl)}" method="POST">
    <Say voice="Polly.Joanna">Welcome to LinguaRelay. Please enter the 4 digit pairing code shown on your browser console.</Say>
  </Gather>
  <Say voice="Polly.Joanna">We did not receive a pairing code. Goodbye.</Say>
</Response>`;
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{7,14}$/.test(phone.trim());
}

export function isOutboundAllowed(phone: string, env: Env): { ok: boolean; reason?: string } {
  const normalized = phone.trim();
  if (!isValidE164(normalized)) {
    return { ok: false, reason: "Phone number must be in E.164 format (for example +14155550123)." };
  }
  if (env.OPEN_DEMO_MODE === "true") {
    if (!/^\+1[2-9]\d{9}$/.test(normalized)) {
      return { ok: false, reason: "OPEN_DEMO_MODE allows US/CA (+1) E.164 numbers only." };
    }
    return { ok: true };
  }
  const allowRaw = (env.ALLOWED_OUTBOUND_NUMBERS ?? "").trim();
  if (!allowRaw) {
    return {
      ok: false,
      reason: "ALLOWED_OUTBOUND_NUMBERS is empty. Add your test numbers before placing real Twilio calls.",
    };
  }
  const allowed = allowRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!allowed.includes(normalized)) {
    return {
      ok: false,
      reason: "Destination number is not in ALLOWED_OUTBOUND_NUMBERS.",
    };
  }
  return { ok: true };
}

/**
 * Verifies Twilio's HMAC-SHA1 X-Twilio-Signature header using Web Crypto.
 */
export async function verifyTwilioSignature(
  authToken: string,
  signatureHeader: string | null,
  url: string,
  params: Record<string, string>
): Promise<boolean> {
  if (!signatureHeader || !authToken) return false;

  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += key + params[key];
  }

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(authToken),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  const bytes = new Uint8Array(sigBuf);
  let binary = "";
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  const expected = btoa(binary);
  return timingSafeEqual(expected, signatureHeader.trim());
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function placeTwilioOutboundCall(
  env: Env,
  opts: {
    to: string;
    twimlUrl: string;
    statusCallbackUrl: string;
  }
): Promise<{ callSid: string; status: string }> {
  const sid = env.TWILIO_ACCOUNT_SID;
  const token = env.TWILIO_AUTH_TOKEN;
  const from = env.TWILIO_PHONE_NUMBER;
  if (!sid || !token || !from) {
    throw new Error("Missing TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, or TWILIO_PHONE_NUMBER.");
  }

  const allow = isOutboundAllowed(opts.to, env);
  if (!allow.ok) {
    throw new Error(allow.reason ?? "Outbound number not allowed.");
  }

  const body = new URLSearchParams({
    To: opts.to,
    From: from,
    Url: opts.twimlUrl,
    Method: "POST",
    TimeLimit: "180",
    StatusCallback: opts.statusCallbackUrl,
    StatusCallbackMethod: "POST",
    StatusCallbackEvent: "initiated ringing answered completed",
  });

  const auth = btoa(`${sid}:${token}`);
  const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Twilio API error (${resp.status}): ${errText.slice(0, 240)}`);
  }

  const data = (await resp.json()) as { sid: string; status: string };
  return { callSid: data.sid, status: data.status };
}
