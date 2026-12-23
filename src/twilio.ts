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
      return { ttsProvider: "Google", voice: "cmn-CN-Chirp3-HD-Aoede" };
    case "zh-TW":
      return { ttsProvider: "Google", voice: "cmn-TW-Wavenet-A" };
    case "ja-JP":
      return { ttsProvider: "Google", voice: "ja-JP-Chirp3-HD-Kore" };
    case "ko-KR":
      return { ttsProvider: "Google", voice: "ko-KR-Chirp3-HD-Aoede" };
    case "es-US":
      return { ttsProvider: "Google", voice: "es-US-Chirp3-HD-Aoede" };
    case "fr-FR":
      return { ttsProvider: "Google", voice: "fr-FR-Chirp3-HD-Aoede" };
    case "de-DE":
      return { ttsProvider: "Google", voice: "de-DE-Chirp3-HD-Aoede" };
    case "it-IT":
      return { ttsProvider: "Google", voice: "it-IT-Chirp3-HD-Aoede" };
    case "pt-BR":
      return { ttsProvider: "Google", voice: "pt-BR-Chirp3-HD-Aoede" };
    case "hi-IN":
      return { ttsProvider: "Google", voice: "hi-IN-Chirp3-HD-Aoede" };
    case "vi-VN":
      return { ttsProvider: "Google", voice: "vi-VN-Chirp3-HD-Aoede" };
    default:
      return { ttsProvider: "Google", voice: "en-US-Chirp3-HD-Aoede" };
  }
}

const PRESET_TITLE_LOCALIZATIONS: Record<string, Record<string, string>> = {
  "Dog Bath & Grooming Appointment": {
    "zh-CN": "狗狗洗澡美容预约",
    "zh-TW": "狗狗洗澡美容預約",
    "ja-JP": "犬のシャンプーとトリミング予約",
    "ko-KR": "강아지 목욕 및 미용 예약",
    "es-US": "la cita de baño y estética para perro",
    "fr-FR": "le rendez-vous de toilettage pour chien",
    "de-DE": "den Termin zum Hundebaden und Trimmen",
    "it-IT": "l'appuntamento di toelettatura per il cane",
    "pt-BR": "o horário de banho e tosa do cachorro",
    "hi-IN": "कुत्ते के नहाने और ग्रूमिंग अपॉइंटमेंट",
    "vi-VN": "lịch tắm và cắt tỉa cho chó",
  },
  "Brake & Oil Checkup": {
    "zh-CN": "刹车和机油检查",
    "zh-TW": "煞車和機油檢查",
    "ja-JP": "ブレーキとオイル点検",
    "ko-KR": "브레이크 및 오일 점검",
    "es-US": "la revisión de frenos y aceite",
    "fr-FR": "la révision des freins et de l'huile",
    "de-DE": "die Bremsen- und Ölprüfung",
    "it-IT": "il controllo freni e olio",
    "pt-BR": "a revisão de freios e óleo",
    "hi-IN": "ब्रेक और ऑयल जांच",
    "vi-VN": "kiểm tra phanh và dầu",
  },
  "Quiet Indoor Dinner Table": {
    "zh-CN": "安静的室内晚餐订位",
    "zh-TW": "安靜的室內晚餐訂位",
    "ja-JP": "静かな店内ディナーの予約",
    "ko-KR": "조용한 실내 저녁 테이블 예약",
    "es-US": "una mesa tranquila en el interior para cenar",
    "fr-FR": "une table calme en intérieur pour le dîner",
    "de-DE": "einen ruhigen Tisch drinnen zum Abendessen",
    "it-IT": "un tavolo tranquillo all'interno per cena",
    "pt-BR": "uma mesa tranquila interna para o jantar",
    "hi-IN": "शांत इनडोर डिनर टेबल",
    "vi-VN": "bàn ăn tối yên tĩnh trong nhà",
  },
};

export function localizePresetTitle(language: string, title: string): string {
  const mapped = PRESET_TITLE_LOCALIZATIONS[title.trim()];
  if (!mapped) return title;
  return mapped[language] ?? title;
}

export function buildLocalizedGreeting(
  language: string,
  requesterName: string,
  title: string,
  purpose: "initial" | "followup" | "short_notice" | "paired" = "initial"
): string {
  const localTitle = localizePresetTitle(language, title);
  switch (language) {
    case "zh-CN":
      if (purpose === "followup") {
        return `你好，我是帮${requesterName}回电话的AI助手，刚才有几个细节还没确认清楚，方便再聊半分钟吗？`;
      }
      if (purpose === "short_notice") {
        return `你好，我是帮${requesterName}打电话的AI助手，想确认下原定时间还行不行？`;
      }
      return `你好，我是帮${requesterName}打电话的AI助手，想确认一下${localTitle}，通话会录音并转成文字记录。现在方便聊一两句吗？`;

    case "zh-TW":
      if (purpose === "followup") {
        return `你好，我是幫${requesterName}回電話的AI助理，剛才有幾個細節還沒確認清楚，方便再聊半分鐘嗎？`;
      }
      if (purpose === "short_notice") {
        return `你好，我是幫${requesterName}打電話的AI助理，想確認一下原定時間還方便嗎？`;
      }
      return `你好，我是幫${requesterName}打電話的AI助理，想確認一下${localTitle}，通話會轉成文字紀錄。現在方便聊一兩句嗎？`;

    case "ja-JP":
      if (purpose === "followup") {
        return `お世話になります。${requesterName}の代理で折り返したAIアシスタントです。未確認だった点だけ少しお伺いしてもよろしいですか。`;
      }
      if (purpose === "short_notice") {
        return `こんにちは。${requesterName}のAIアシスタントです。元の予約時間で変更がないか確認です。`;
      }
      return `こんにちは、${requesterName}の代理でお電話したAIアシスタントです。${localTitle}の件で確認があり、内容は文字に記録されます。今よろしいですか？`;

    case "ko-KR":
      if (purpose === "followup") {
        return `안녕하세요, ${requesterName}님 대신 다시 전화드린 AI 비서입니다. 아까 못 확인한 부분만 잠깐 여쭤봐도 될까요?`;
      }
      if (purpose === "short_notice") {
        return `안녕하세요, ${requesterName}님의 AI 비서입니다. 기존 예약 시간에 변동 없는지 확인차 전화드렸어요.`;
      }
      return `안녕하세요, ${requesterName}님 대신 전화드린 AI 비서입니다. ${localTitle} 확인차 연락드렸고 통화는 문자 기록됩니다. 지금 잠깐 괜찮으세요?`;

    case "es-US":
      if (purpose === "followup") {
        return `Hola, soy un asistente de IA llamando de nuevo por ${requesterName}. Solo quería confirmar un par de detalles pendientes, ¿tiene un momento?`;
      }
      if (purpose === "short_notice") {
        return `Hola, soy el asistente de IA de ${requesterName}, llamando rapidito para confirmar si nuestra cita sigue igual.`;
      }
      return `Hola, soy un asistente de IA llamando de parte de ${requesterName} por ${localTitle}. La llamada se transcribe. ¿Tiene un minuto?`;

    case "fr-FR":
      if (purpose === "followup") {
        return `Bonjour, c'est un assistant IA qui rappelle pour ${requesterName}, juste pour boucler un ou deux détails encore ouverts.`;
      }
      if (purpose === "short_notice") {
        return `Bonjour, je suis l'assistant IA de ${requesterName}. J'appelle vite fait pour voir si le rendez-vous est toujours bon.`;
      }
      return `Bonjour, je suis un assistant IA appelant pour ${requesterName} au sujet de ${localTitle}. L'appel est transcrit. Vous avez une minute ?`;

    case "de-DE":
      if (purpose === "followup") {
        return `Hallo, ich bin ein KI-Assistent und rufe kurz nochmal für ${requesterName} an, um nur die offenen Punkte zu klären.`;
      }
      if (purpose === "short_notice") {
        return `Hallo, hier ist der KI-Assistent von ${requesterName}. Kurze Frage: bleibt unser Termin wie geplant?`;
      }
      return `Hallo, ich bin ein KI-Assistent im Auftrag von ${requesterName} wegen ${localTitle}. Das Gespräch wird transkribiert. Haben Sie kurz Zeit?`;

    case "it-IT":
      if (purpose === "followup") {
        return `Ciao, sono un assistente IA che richiama per ${requesterName}, solo per chiudere gli ultimi dettagli rimasti aperti.`;
      }
      if (purpose === "short_notice") {
        return `Ciao, sono l'assistente IA di ${requesterName}. Chiamo al volo per capire se l'appuntamento è confermato.`;
      }
      return `Ciao, sono un assistente IA che chiama per ${requesterName} riguardo a ${localTitle}. La chiamata viene trascritta. Ha un minuto?`;

    case "pt-BR":
      if (purpose === "followup") {
        return `Oi, sou um assistente de IA ligando de volta por ${requesterName}, só para confirmar uns detalhes que ficaram pendentes.`;
      }
      if (purpose === "short_notice") {
        return `Oi, sou o assistente de IA de ${requesterName}. Ligo rapidinho para confirmar se o horário continua valendo.`;
      }
      return `Oi, sou um assistente de IA ligando por ${requesterName} sobre ${localTitle}. A ligação é transcrita. Você tem um minutinho?`;

    case "hi-IN":
      if (purpose === "followup") {
        return `नमस्ते, मैं ${requesterName} की तरफ़ से दोबारा कॉल करने वाला AI सहायक हूं। बस कुछ बची हुई बातें कन्फर्म करनी थीं।`;
      }
      if (purpose === "short_notice") {
        return `नमस्ते, मैं ${requesterName} का AI सहायक हूं। बस यह पूछना था कि हमारी बुकिंग अभी भी पक्की है ना?`;
      }
      return `नमस्ते, मैं ${requesterName} की ओर से ${localTitle} के लिए कॉल करने वाला AI सहायक हूं। यह कॉल ट्रांसक्राइब होगी। क्या आपके पास एक मिनट है?`;

    case "vi-VN":
      if (purpose === "followup") {
        return `Chào bạn, tôi là trợ lý AI gọi lại giúp ${requesterName}, chỉ hỏi nhanh vài chi tiết còn thiếu thôi.`;
      }
      if (purpose === "short_notice") {
        return `Chào bạn, tôi là trợ lý AI của ${requesterName}, gọi nhanh xem lịch hẹn ban đầu còn giữ không nhé.`;
      }
      return `Chào bạn, tôi là trợ lý AI gọi giúp ${requesterName} về ${localTitle}. Cuộc gọi có ghi chép lại. Bạn có rảnh một phút không?`;

    default:
      if (purpose === "followup") {
        return `Hi again! I'm an AI assistant calling back for ${requesterName} just to nail down a couple quick details we didn't finish. Got a second?`;
      }
      if (purpose === "short_notice") {
        return `Hey there, I'm an AI assistant calling for ${requesterName} just to double-check we're still good for the appointment?`;
      }
      return `Hi there! I'm an AI assistant calling for ${requesterName} about ${localTitle}, just letting you know this call is recorded and transcribed. Got a quick minute?`;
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
  if (useNova3) {
    return {
      transcriptionProvider: "deepgram",
      speechModel: "nova-3-general",
      transcriptionLanguage: codeSwitchMulti ? "multi" : language,
      ttsLanguage: language,
    };
  }
  return {
    transcriptionProvider: "google",
    speechModel: "telephony",
    transcriptionLanguage: language,
    ttsLanguage: language,
  };
}

const LOCALIZED_PHONE_HINTS: Record<string, string[]> = {
  "zh-CN": [
    "方便", "不方便", "在忙", "一个小时", "半小时", "明天", "周四", "下午",
    "美元", "全包", "大狗", "金毛", "取消", "免费取消", "预约", "确认", "再打", "回拨", "打错",
  ],
  "zh-TW": [
    "方便", "不方便", "在忙", "一個小時", "半小時", "明天", "週四", "下午",
    "美元", "全包", "大狗", "黃金獵犬", "取消", "免費取消", "預約", "確認", "再打", "回撥", "打錯",
  ],
  "ja-JP": [
    "確認", "予約", "キャンセル", "無料", "大型犬", "木曜日", "午後", "今忙しい", "後で", "1時間後", "間違い電話",
  ],
  "ko-KR": [
    "확인", "예약", "취소", "무료 취소", "대형견", "목요일", "오후", "바빠요", "나중에", "한 시간 후", "잘못 걸었어요",
  ],
  "es-US": [
    "confirmar", "cita", "total", "recargo", "cancelación", "24 horas", "jueves", "no puedo ahora", "en una hora", "número equivocado",
  ],
  "fr-FR": [
    "confirmer", "rendez-vous", "total", "supplément", "annulation", "24 heures", "jeudi", "pas maintenant", "dans une heure", "faux numéro",
  ],
  "de-DE": [
    "bestätigen", "Termin", "Gesamtpreis", "Aufpreis", "Stornierung", "24 Stunden", "Donnerstag", "gerade schlecht", "in einer Stunde", "verwählt",
  ],
  "it-IT": [
    "confermare", "appuntamento", "totale", "supplemento", "cancellazione", "24 ore", "giovedì", "non posso ora", "tra un'ora", "numero sbagliato",
  ],
  "pt-BR": [
    "confirmar", "horário", "total", "adicional", "cancelamento", "24 horas", "quinta-feira", "agora não dá", "em uma hora", "número errado",
  ],
  "hi-IN": [
    "कन्फर्म", "अपॉइंटमेंट", "कुल", "कैंसिलेशन", "24 घंटे", "गुरुवार", "अभी व्यस्त", "एक घंटे बाद", "गलत नंबर",
  ],
  "vi-VN": [
    "xác nhận", "lịch hẹn", "tổng cộng", "phụ phí", "hủy", "24 giờ", "thứ năm", "đang bận", "một tiếng nữa", "nhầm số",
  ],
};

export function buildDynamicHints(input: {
  language?: string;
  businessName?: string;
  requesterName?: string;
  title?: string;
  budgetCapUsd?: number | null;
  slotLabels?: string[];
}): string {
  const lang = input.language ?? "en-US";
  if (lang !== "en-US" && LOCALIZED_PHONE_HINTS[lang]) {
    const terms = new Set<string>(LOCALIZED_PHONE_HINTS[lang]);
    if (typeof input.budgetCapUsd === "number") {
      if (lang === "zh-CN" || lang === "zh-TW") terms.add(`${input.budgetCapUsd}美元`);
      else if (lang === "ja-JP") terms.add(`${input.budgetCapUsd}ドル`);
      else if (lang === "ko-KR") terms.add(`${input.budgetCapUsd}달러`);
      else terms.add(`$${input.budgetCapUsd}`);
    }
    return Array.from(terms).filter(Boolean).join(", ").slice(0, 380);
  }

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
  recordingStatusCallbackUrl?: string;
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
  const recordingBlock = opts.recordingStatusCallbackUrl
    ? `  <Start>\n    <Recording channels="dual" recordingStatusCallback="${escapeXml(opts.recordingStatusCallbackUrl)}" recordingStatusCallbackEvent="completed" />\n  </Start>\n`
    : "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
${recordingBlock}  <Connect action="${escapeXml(opts.actionUrl)}">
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
      turnMinSilence="550"
      speechTimeout="1500">
${params}
    </ConversationRelay>
  </Connect>
</Response>`;
}

export function buildInboundPinGatherTwiml(actionUrl: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather numDigits="4" timeout="12" action="${escapeXml(actionUrl)}" method="POST">
    <Say voice="Polly.Joanna-Neural">Welcome to LinguaRelay. Please enter the 4 digit pairing code shown on your browser console.</Say>
  </Gather>
  <Say voice="Polly.Joanna-Neural">We did not receive a pairing code. Goodbye.</Say>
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
