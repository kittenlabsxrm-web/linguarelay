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
    case "zh-TW":
      return { ttsProvider: "google", voice: "cmn-TW-Wavenet-A" };
    case "ja-JP":
      return { ttsProvider: "google", voice: "ja-JP-Neural2-B" };
    case "ko-KR":
      return { ttsProvider: "google", voice: "ko-KR-Neural2-A" };
    case "es-US":
      return { ttsProvider: "google", voice: "es-US-Neural2-A" };
    case "fr-FR":
      return { ttsProvider: "google", voice: "fr-FR-Neural2-A" };
    case "de-DE":
      return { ttsProvider: "google", voice: "de-DE-Neural2-A" };
    case "it-IT":
      return { ttsProvider: "google", voice: "it-IT-Neural2-A" };
    case "pt-BR":
      return { ttsProvider: "google", voice: "pt-BR-Neural2-A" };
    case "hi-IN":
      return { ttsProvider: "google", voice: "hi-IN-Neural2-A" };
    case "vi-VN":
      return { ttsProvider: "google", voice: "vi-VN-Wavenet-A" };
    default:
      return { ttsProvider: "google", voice: "en-US-Journey-F" };
  }
}

export function buildLocalizedGreeting(
  language: string,
  requesterName: string,
  title: string,
  purpose: "initial" | "followup" | "short_notice" | "paired" = "initial"
): string {
  switch (language) {
    case "zh-CN":
      if (purpose === "followup") {
        return `您好，我是代${requesterName}回拨的AI助手LinguaRelay，只补充确认刚才尚未落实的几项细节，不会更改已确认的内容。`;
      }
      if (purpose === "short_notice") {
        return `您好，我是代${requesterName}致电的AI助手，想确认原定预约是否仍然有效。`;
      }
      return `您好，我是AI助手LinguaRelay，受${requesterName}委托致电确认${title}。本次通话将转写用于书面核对，请问现在方便吗？`;

    case "zh-TW":
      if (purpose === "followup") {
        return `您好，我是代${requesterName}回撥的AI助理LinguaRelay，僅補充確認剛才尚未落實的細節，不會更改已確認的內容。`;
      }
      if (purpose === "short_notice") {
        return `您好，我是代${requesterName}致電的AI助理，想確認原定預約是否仍然有效。`;
      }
      return `您好，我是AI助理LinguaRelay，受${requesterName}委託致電確認${title}。本次通話將轉寫用於書面核對，請問現在方便嗎？`;

    case "ja-JP":
      if (purpose === "followup") {
        return `お電話ありがとうございます。${requesterName}様の代理でAIアシスタントのLinguaRelayが折り返しお電話しております。先ほど未確認だった点のみ確認させてください。`;
      }
      if (purpose === "short_notice") {
        return `こんにちは。${requesterName}様の代理でAIアシスタントがお電話しております。本日のご予約に変更がないか最終確認させてください。`;
      }
      return `こんにちは。${requesterName}様の代理でお電話しております、AIアシスタントのLinguaRelayです。${title}の確認でお時間よろしいでしょうか。記録のため内容を文字起こしします。`;

    case "ko-KR":
      if (purpose === "followup") {
        return `안녕하세요. ${requesterName}님을 대신해 다시 전화드린 AI 비서 LinguaRelay입니다. 앞서 확인되지 않은 항목만 간단히 확인하겠습니다.`;
      }
      if (purpose === "short_notice") {
        return `안녕하세요. ${requesterName}님의 AI 비서입니다. 예약 일정에 변동이 없는지 최종 확인차 연락드렸습니다.`;
      }
      return `안녕하세요. ${requesterName}님을 대신해 전화드린 AI 비서 LinguaRelay입니다. ${title} 확인을 위해 연락드렸으며, 요약 전달을 위해 통화 내용이 문자 기록됩니다.`;

    case "es-US":
      if (purpose === "followup") {
        return `Hola, soy LinguaRelay, un asistente de IA llamando nuevamente de parte de ${requesterName}. Solo necesito confirmar los detalles pendientes sin cambiar lo ya acordado.`;
      }
      if (purpose === "short_notice") {
        return `Hola, soy el asistente de IA de ${requesterName}. Llamo brevemente para reconfirmar si nuestra cita sigue en pie.`;
      }
      return `Hola, soy LinguaRelay, un asistente de IA que llama en nombre de ${requesterName} respecto a ${title}. Esta llamada se transcribe para entregar un resumen escrito.`;

    case "fr-FR":
      if (purpose === "followup") {
        return `Bonjour, je suis LinguaRelay, un assistant IA rappelant pour ${requesterName}. Je souhaite uniquement confirmer les points encore en attente.`;
      }
      if (purpose === "short_notice") {
        return `Bonjour, je suis l'assistant IA de ${requesterName}. J'appelle pour reconfirmer si notre rendez-vous est toujours maintenu.`;
      }
      return `Bonjour, je suis LinguaRelay, un assistant IA appelant au nom de ${requesterName} pour ${title}. Cet appel est transcrit afin de partager un résumé écrit.`;

    case "de-DE":
      if (purpose === "followup") {
        return `Guten Tag, hier ist LinguaRelay, ein KI-Assistent im Auftrag von ${requesterName}. Ich möchte nur die noch offenen Punkte kurz klären.`;
      }
      if (purpose === "short_notice") {
        return `Guten Tag, ich rufe kurz im Auftrag von ${requesterName} an, um zu bestätigen, ob der Termin weiterhin gilt.`;
      }
      return `Guten Tag, hier ist LinguaRelay, ein KI-Assistent im Auftrag von ${requesterName} wegen ${title}. Dieses Gespräch wird für eine schriftliche Zusammenfassung transkribiert.`;

    case "it-IT":
      if (purpose === "followup") {
        return `Salve, sono LinguaRelay, un assistente IA che richiama per conto di ${requesterName} solo per confermare i dettagli rimasti in sospeso.`;
      }
      if (purpose === "short_notice") {
        return `Salve, sono l'assistente IA di ${requesterName}. Chiamo brevemente per riconfermare l'appuntamento.`;
      }
      return `Salve, sono LinguaRelay, un assistente IA che chiama per conto di ${requesterName} riguardo a ${title}. Questa chiamata viene trascritta per fornire un riepilogo scritto.`;

    case "pt-BR":
      if (purpose === "followup") {
        return `Olá, sou o LinguaRelay, um assistente de IA ligando novamente em nome de ${requesterName} apenas para confirmar os detalhes pendentes.`;
      }
      if (purpose === "short_notice") {
        return `Olá, sou o assistente de IA de ${requesterName}. Estou ligando para reconfirmar se nosso horário continua confirmado.`;
      }
      return `Olá, sou o LinguaRelay, um assistente de IA ligando em nome de ${requesterName} sobre ${title}. Esta chamada é transcrita para gerar um resumo por escrito.`;

    case "hi-IN":
      if (purpose === "followup") {
        return `नमस्ते, मैं LinguaRelay हूं, ${requesterName} की ओर से एक AI सहायक। मैं केवल बचे हुए विवरणों की पुष्टि के लिए दोबारा कॉल कर रहा हूं।`;
      }
      if (purpose === "short_notice") {
        return `नमस्ते, मैं ${requesterName} का AI सहायक हूं। क्या हमारी मूल बुकिंग अभी भी कन्फर्म है?`;
      }
      return `नमस्ते, मैं LinguaRelay हूं, ${requesterName} की ओर से ${title} की पुष्टि के लिए कॉल कर रहा एक AI सहायक। लिखित सारांश के लिए यह कॉल ट्रांसक्राइब की जाएगी।`;

    case "vi-VN":
      if (purpose === "followup") {
        return `Xin chào, tôi là LinguaRelay, trợ lý AI gọi lại thay cho ${requesterName} để xác nhận các thông tin còn thiếu.`;
      }
      if (purpose === "short_notice") {
        return `Xin chào, tôi là trợ lý AI của ${requesterName}, gọi nhanh để xác nhận lại lịch hẹn ban đầu.`;
      }
      return `Xin chào, tôi là LinguaRelay, trợ lý AI gọi thay cho ${requesterName} về ${title}. Cuộc gọi này sẽ được chép lại để gửi bản tóm tắt bằng văn bản.`;

    default:
      if (purpose === "followup") {
        return `Hi, this is LinguaRelay, an AI assistant calling back briefly for ${requesterName} to confirm only the remaining unresolved details without changing the rest of the booking.`;
      }
      if (purpose === "short_notice") {
        return `Hello, this is the AI assistant calling for ${requesterName} for a quick short-notice confirmation. Are we still confirmed as scheduled?`;
      }
      return `Hello, this is LinguaRelay, an AI assistant calling on behalf of ${requesterName} regarding ${title}. This call may be transcribed to share a written summary.`;
  }
}

export const NOVA3_LANGUAGES = new Set([
  "en-US",
  "es-US",
  "fr-FR",
  "de-DE",
  "it-IT",
  "pt-BR",
  "hi-IN",
]);

export function getSttConfigForLanguage(
  language: string,
  codeSwitchMulti = false
): {
  transcriptionProvider: string;
  speechModel: string;
  transcriptionLanguage: string;
  ttsLanguage: string;
} {
  const useNova3 = NOVA3_LANGUAGES.has(language);
  return {
    transcriptionProvider: "deepgram",
    speechModel: useNova3 ? "nova-3-general" : "nova-2-general",
    transcriptionLanguage: useNova3 && codeSwitchMulti ? "multi" : language,
    ttsLanguage: language,
  };
}

export function buildDynamicHints(input: {
  businessName?: string;
  requesterName?: string;
  title?: string;
  budgetCapUsd?: number | null;
  slotLabels?: string[];
}): string {
  const terms = new Set<string>([
    "confirm",
    "appointment",
    "total",
    "surcharge",
    "cancellation",
    "24 hours",
    "Thursday",
    "Friday",
    "Saturday",
    "press 1",
    "press 2",
  ]);
  if (input.businessName) terms.add(input.businessName.trim());
  if (input.requesterName) terms.add(input.requesterName.trim());
  if (input.title) terms.add(input.title.trim());
  if (typeof input.budgetCapUsd === "number") terms.add(`$${input.budgetCapUsd}`);
  for (const label of input.slotLabels ?? []) {
    if (label.trim()) terms.add(label.trim());
  }
  return Array.from(terms).filter(Boolean).join(", ").slice(0, 380);
}

export function buildRepeatRequestPhrase(language: string): string {
  switch (language) {
    case "zh-CN":
      return "抱歉，刚才电话信号有点不清楚，您能把最后那个细节慢慢再说一遍吗？";
    case "zh-TW":
      return "抱歉，剛才電話訊號有點不清楚，您能把最後那個細節慢慢再說一遍嗎？";
    case "ja-JP":
      return "すみません、少し聞き取りづらかったので、今の内容をもう一度ゆっくり教えていただけますか。";
    case "ko-KR":
      return "죄송합니다. 방금 통화 소리가 조금 흐렸습니다. 마지막 내용을 천천히 한 번만 다시 말씀해 주시겠어요?";
    case "es-US":
      return "Disculpe, se cortó un poco la línea. ¿Podría repetir ese último detalle despacio, por favor?";
    case "fr-FR":
      return "Désolé, la ligne a un peu coupé. Pourriez-vous répéter ce dernier détail lentement ?";
    case "de-DE":
      return "Entschuldigung, die Leitung war kurz undeutlich. Könnten Sie das letzte Detail bitte langsam wiederholen?";
    case "it-IT":
      return "Mi scusi, la linea si è sentita male. Potrebbe ripetere lentamente quest'ultimo dettaglio?";
    case "pt-BR":
      return "Desculpe, a ligação falhou um pouco. Poderia repetir esse último detalhe devagar?";
    case "hi-IN":
      return "माफ़ कीजिए, आवाज़ साफ़ नहीं आई। क्या आप आखिरी जानकारी धीरे से दोहरा सकते हैं?";
    case "vi-VN":
      return "Xin lỗi, đường dây hơi rè. Bạn có thể nhắc lại chậm hơn thông tin vừa rồi không?";
    default:
      return "Sorry, the phone line broke up for a moment. Could you repeat that last detail slowly so I record it accurately?";
  }
}

export interface ConversationRelayTwimlOptions {
  wsUrl: string;
  actionUrl: string;
  welcomeGreeting: string;
  language: string;
  hints?: string;
  codeSwitchMulti?: boolean;
  customParameters?: Record<string, string>;
}

export function buildConversationRelayTwiml(opts: ConversationRelayTwimlOptions): string {
  const { ttsProvider, voice } = getVoiceForLanguage(opts.language);
  const stt = getSttConfigForLanguage(opts.language, opts.codeSwitchMulti);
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
      ttsLanguage="${escapeXml(stt.ttsLanguage)}"
      transcriptionProvider="${escapeXml(stt.transcriptionProvider)}"
      speechModel="${escapeXml(stt.speechModel)}"
      transcriptionLanguage="${escapeXml(stt.transcriptionLanguage)}"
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
