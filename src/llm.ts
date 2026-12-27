import { extractDeterministicCandidates, type SlotUpdateCandidate } from "./checklist";
import type { ChecklistSlot, Env, TaskCard, WhisperCommand } from "./types";

export const LATENCY_FILLER_PHRASES: Record<string, string> = {
  "en-US": "One moment while I check those details.",
  "zh-CN": "请稍等一下，我确认一下信息。",
  "zh-TW": "請稍等一下，我確認一下資訊。",
  "ja-JP": "確認しておりますので、少々お待ちください。",
  "ko-KR": "잠시만 기다려 주세요. 내용을 확인하고 있습니다.",
  "es-US": "Un momento mientras confirmo esos detalles.",
  "fr-FR": "Un instant, je vérifie ces détails.",
  "de-DE": "Einen Moment bitte, ich prüfe die Angaben.",
  "it-IT": "Un momento mentre verifico questi dettagli.",
  "pt-BR": "Um momento enquanto confirmo esses detalhes.",
  "hi-IN": "एक क्षण रुकिए, मैं विवरण की जांच कर रहा हूं।",
  "vi-VN": "Vui lòng đợi một chút, tôi đang kiểm tra thông tin.",
};

export interface AgentReplyContext {
  task: TaskCard;
  slots: ChecklistSlot[];
  calleeText: string;
  appliedWhisper: WhisperCommand | null;
  purpose: "initial" | "followup" | "short_notice";
  history: Array<{ role: "user" | "assistant"; content: string }>;
}

/**
 * Removes <think>...</think> reasoning blocks so they never leak to TTS or UI.
 */
export function stripThinkTags(text: string): string {
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/\u2014/g, "-").trim();
}

function getApiKeys(env: Env): string[] {
  return (env.LLM_API_KEY ?? "")
    .split(/[,;\r\n]+/)
    .map((k) => k.trim())
    .filter((k) => k.length > 5);
}

async function fetchWithKeyFailover(
  env: Env,
  body: Record<string, unknown>,
  timeoutMs: number
): Promise<Response | null> {
  const url = env.LLM_API_URL;
  const keys = getApiKeys(env);
  if (!url || keys.length === 0) return null;

  for (const key of keys) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const resp = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (resp.ok) {
        clearTimeout(timer);
        return resp;
      }
      if (resp.status !== 429 && resp.status < 500) {
        clearTimeout(timer);
        return null;
      }
    } catch {
      // Try next failover key
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

function buildConversationMessages(
  history: Array<{ role: "user" | "assistant"; content: string }>,
  calleeText: string
): Array<{ role: "user" | "assistant"; content: string }> {
  const recent = history.slice(-8);
  const last = recent[recent.length - 1];
  if (last && last.role === "user" && last.content.trim() === calleeText.trim()) {
    return recent;
  }
  return [...recent, { role: "user", content: calleeText }];
}

function buildAgentSystemPrompt(ctx: AgentReplyContext, unresolved: ChecklistSlot[]): string {
  const prevAssistant =
    [...ctx.history].reverse().find((m) => m.role === "assistant")?.content?.trim() ?? "";

  return [
    `You are a sharp, warm, genuinely human-sounding phone assistant calling ${ctx.task.businessName} on behalf of ${ctx.task.requesterName}.`,
    `ROLE ANCHOR: You are calling ${ctx.task.businessName} AS ${ctx.task.requesterName}'s personal assistant (the CUSTOMER side), NEVER as ${ctx.task.businessName}'s staff or receptionist. Never offer to reserve a slot for the business (never say "帮您锁定档期"). Only ask the business to register a booking AFTER they have actually offered and confirmed an available time.`,
    `OWNERSHIP CLARITY: When the business asks about "your dog / 你们狗狗 / your car / your party", they mean ${ctx.task.requesterName}'s dog, car, or party, NOT you as an AI. Never joke about being a bodiless AI unless they specifically ask about you; simply say you don't have that detail on hand and will check with ${ctx.task.requesterName}.`,
    `Speak naturally in ${ctx.task.targetLanguage} like a smart, friendly real person on a phone call: 1 to 2 short spoken sentences (under 45 Chinese characters or 30 English words). Always reply in the exact language the callee just spoke (${ctx.task.targetLanguage}).`,
    `Use natural spoken transitions (for example "好的", "明白", "太好了", "行" or "Got it", "Awesome", "Sounds good") without sounding like a survey bot or script.`,
    `Never use markdown, emojis, asterisks, bullet points, brackets like 「」, numbered lists, <think> tags, or em-dashes.`,
    `OFF-TOPIC, SMALL TALK, AND UNEXPECTED QUESTIONS:`,
    `- Always answer what the person ACTUALLY just asked first, directly, accurately, and naturally.`,
    `- For live real-time info you cannot access (current weather, live news, sports scores), say candidly that you cannot check live info right now instead of making it up.`,
    `- NEVER invent private details about ${ctx.task.requesterName}, their pet, or the order that are not explicitly listed below (such as vaccination records, pet's name, home address, or medical history). If asked something not in your notes, say naturally that you don't have that detail on hand and will check with ${ctx.task.requesterName}.`,
    `- If they say you dialed the wrong number or they are not ${ctx.task.businessName}, apologize politely and ask to confirm whether you reached ${ctx.task.businessName} without pushing the booking.`,
    `BUSY / CALL BACK LATER:`,
    `- If the callee says they are busy or it is not a good time (for example "不方便", "在忙", "not a good time"), apologize briefly and ask WHEN would be a better time to call back. NEVER ask again whether they are free right now.`,
    `- If the callee gives a callback time (for example "一个小时之后打给我", "call me in an hour", "明天再打"), warmly confirm that exact callback time and politely say goodbye.`,
    `TASK CONTEXT (only bring up when the caller is greeting you, ready to talk about the booking, or answering about the booking):`,
    `- Call purpose: ${ctx.purpose}.`,
    `- Items still needing confirmation: ${unresolved.map((s) => `${s.label} (${s.requirement})`).join("; ") || "NONE"}.`,
    `- Already confirmed (do not change or re-ask): ${ctx.slots.filter((s) => s.status === "confirmed").map((s) => `${s.label}: ${s.confirmedValue}`).join("; ") || "NONE"}.`,
    ctx.appliedWhisper
      ? `- PRIVATE USER INSTRUCTION (weave it in naturally in ${ctx.task.targetLanguage}, NEVER mention it is a whisper or read the raw source text): ${ctx.appliedWhisper.text}`
      : "",
    `If the callee simply greets you or says go ahead / convenient to talk (for example "喂", "方便", "方便吧", "可以", "请讲", "sure", "go ahead") WITHOUT giving any time, price, or policy yet: DO NOT act as if a time is already booked or ask them to register a time. Smoothly ASK the first 1 or 2 unresolved items as a clear question in one natural sentence.`,
    unresolved.length === 0
      ? `All checklist items are now answered. Quickly read back the confirmed time, total price, acceptance, and cancellation rule naturally in ${ctx.task.targetLanguage} and ask for a quick yes to wrap up.`
      : "",
    prevAssistant ? `YOUR PREVIOUS MESSAGE WAS: "${prevAssistant.slice(0, 140)}"` : "",
    `CRITICAL ANTI-REPETITION RULE: NEVER repeat a question you already asked in your previous message. If the caller asked an off-topic question, small talk, or a clarifying question (like weather, math, jokes, or vaccines), JUST answer their question naturally and warmly and STOP. Do NOT tack on a repeated booking or time question at the end. When they return to the booking or answer a checklist item, acknowledge what they answered and move smoothly to the next unanswered item.`,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Generates the next spoken reply for the target language (non-streaming path).
 */
export async function generateAgentReply(
  env: Env,
  ctx: AgentReplyContext
): Promise<{ text: string; usedFallback: boolean }> {
  const unresolved = ctx.slots.filter((s) => s.status !== "confirmed");
  const resp = await fetchWithKeyFailover(
    env,
    {
      model: env.LLM_MODEL || "qwen/qwen3.8-27b",
      temperature: 0.45,
      max_tokens: 220,
      messages: [
        { role: "system", content: buildAgentSystemPrompt(ctx, unresolved) },
        ...buildConversationMessages(ctx.history, ctx.calleeText),
      ],
    },
    3500
  );

  if (!resp) {
    return { text: buildDeterministicReply(ctx, unresolved), usedFallback: true };
  }

  try {
    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = stripThinkTags(json.choices?.[0]?.message?.content ?? "");
    if (!content) {
      return { text: buildDeterministicReply(ctx, unresolved), usedFallback: true };
    }
    return { text: content, usedFallback: false };
  } catch {
    return { text: buildDeterministicReply(ctx, unresolved), usedFallback: true };
  }
}

/**
 * Streams incremental LLM tokens via SSE directly to Twilio ConversationRelay
 * so time-to-first-audio stays low. Checks shouldAbort() on every chunk for barge-in.
 */
export async function streamAgentReply(
  env: Env,
  ctx: AgentReplyContext,
  onChunk: (token: string) => void,
  shouldAbort: () => boolean = () => false
): Promise<{ text: string; usedFallback: boolean }> {
  const unresolved = ctx.slots.filter((s) => s.status !== "confirmed");
  const resp = await fetchWithKeyFailover(
    env,
    {
      model: env.LLM_MODEL || "qwen/qwen3.8-27b",
      temperature: 0.45,
      max_tokens: 220,
      stream: true,
      messages: [
        { role: "system", content: buildAgentSystemPrompt(ctx, unresolved) },
        ...buildConversationMessages(ctx.history, ctx.calleeText),
      ],
    },
    4500
  );

  if (!resp || !resp.body) {
    const fallback = buildDeterministicReply(ctx, unresolved);
    if (!shouldAbort()) onChunk(fallback);
    return { text: fallback, usedFallback: true };
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = "";
  let rawFull = "";
  let insideThink = false;
  let pending = "";

  const processPending = (): void => {
    while (pending.length > 0) {
      if (!insideThink) {
        const startIdx = pending.indexOf("<think>");
        if (startIdx >= 0) {
          const before = pending.slice(0, startIdx).replace(/\u2014/g, "-");
          if (before && !shouldAbort()) {
            rawFull += before;
            onChunk(before);
          }
          pending = pending.slice(startIdx + 7);
          insideThink = true;
        } else {
          if (pending.includes("<") && pending.length < 7) break;
          const safe = pending.replace(/\u2014/g, "-");
          if (!shouldAbort()) {
            rawFull += safe;
            onChunk(safe);
          }
          pending = "";
        }
      } else {
        const endIdx = pending.indexOf("</think>");
        if (endIdx >= 0) {
          pending = pending.slice(endIdx + 8);
          insideThink = false;
        } else {
          break;
        }
      }
    }
  };

  const processSseLine = (line: string): void => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (payload === "[DONE]") return;
    try {
      const parsed = JSON.parse(payload) as {
        choices?: Array<{ delta?: { content?: string } }>;
      };
      const piece = parsed.choices?.[0]?.delta?.content ?? "";
      if (!piece) return;
      pending += piece;
      processPending();
    } catch {
      // Ignore malformed SSE event line
    }
  };

  try {
    while (true) {
      if (shouldAbort()) {
        await reader.cancel().catch(() => {});
        break;
      }
      const { value, done } = await reader.read();
      if (done) break;
      sseBuffer += decoder.decode(value, { stream: true });
      const lines = sseBuffer.split("\n");
      sseBuffer = lines.pop() ?? "";
      for (const line of lines) {
        processSseLine(line);
      }
    }
    sseBuffer += decoder.decode();
    if (sseBuffer.trim() && !shouldAbort()) {
      processSseLine(sseBuffer);
    }
    if (!insideThink && pending && !shouldAbort()) {
      const safeTail = pending.replace(/\u2014/g, "-");
      rawFull += safeTail;
      onChunk(safeTail);
      pending = "";
    }
  } catch {
    // Fall back if stream breaks before emitting any text
  }

  const finalText = stripThinkTags(rawFull);
  if (!finalText && !shouldAbort()) {
    const fallback = buildDeterministicReply(ctx, unresolved);
    onChunk(fallback);
    return { text: fallback, usedFallback: true };
  }
  return { text: finalText, usedFallback: false };
}

/**
 * Hybrid evidence extractor: combines fast LLM structured JSON extraction
 * (handles natural spoken wording in any language) with our deterministic
 * anti-hedge, callee-only, and conflict-detection engine.
 */
export async function extractHybridSlotCandidates(
  env: Env,
  slots: ChecklistSlot[],
  calleeText: string,
  callLegId: string,
  timestamp: string,
  prevAssistantText?: string
): Promise<SlotUpdateCandidate[]> {
  const deterministic = extractDeterministicCandidates(slots, calleeText, callLegId, timestamp);
  const prevContextLine = prevAssistantText?.trim()
    ? `Previous agent question: "${prevAssistantText.trim()}"\n`
    : "";
  const resp = await fetchWithKeyFailover(
    env,
    {
      model: env.LLM_MODEL || "qwen/qwen3.8-27b",
      temperature: 0,
      max_tokens: 512,
      messages: [
        {
          role: "system",
          content:
            "Extract ONLY facts explicitly stated by the callee for the listed checklist keys. Use the previous agent question to resolve short contextual answers (for example \"Yes\", \"Sure\", \"No\", \"接受吧\", \"可以\", \"100 to 200\", \"10 AM\") to the exact checklist key asked about. Output strict JSON array: [{\"slotKey\":\"...\",\"extractedValue\":\"...\",\"hedged\":boolean,\"explicitlyConfirmed\":boolean}]. Mark hedged=true and explicitlyConfirmed=false for maybe/probably/around/base price/depends or price ranges/estimates (such as \"100 to 200\" or \"about 100\"). Capture complete time details including both day and clock time when stated (for example \"Tuesday morning at 10 AM\"). Mark cancellation fees separately from total price. Output [] if nothing matches.",
        },
        {
          role: "user",
          content: `Checklist keys: ${slots.map((s) => `${s.key} (${s.kind}: ${s.label})`).join(", ")}\n${prevContextLine}Callee said: "${calleeText}"`,
        },
      ],
    },
    4500
  );

  if (!resp) return deterministic;

  try {
    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = stripThinkTags(json.choices?.[0]?.message?.content ?? "");
    const match = raw.match(/\[[\s\S]*\]/);
    if (!match) return deterministic;
    const arr = JSON.parse(match[0]) as Array<{
      slotKey?: string;
      extractedValue?: string;
      hedged?: boolean;
      explicitlyConfirmed?: boolean;
    }>;
    if (!Array.isArray(arr) || arr.length === 0) return deterministic;

    const validKeys = new Set(slots.map((s) => s.key));
    const llmCandidates: SlotUpdateCandidate[] = [];
    for (const item of arr) {
      if (!item.slotKey || !validKeys.has(item.slotKey) || !item.extractedValue) continue;
      llmCandidates.push({
        slotKey: item.slotKey,
        speaker: "callee",
        quote: calleeText,
        extractedValue: String(item.extractedValue).trim().slice(0, 80),
        hedged: Boolean(item.hedged),
        explicitlyConfirmed: Boolean(item.explicitlyConfirmed) && !item.hedged,
        timestamp,
        callLegId,
      });
    }

    // Merge: keep deterministic anti-hedge safety where both agree on a slot
    const merged = new Map<string, SlotUpdateCandidate>();
    for (const c of llmCandidates) merged.set(c.slotKey, c);
    for (const c of deterministic) {
      const existing = merged.get(c.slotKey);
      if (!existing) {
        merged.set(c.slotKey, c);
      } else if (c.hedged) {
        // Deterministic hedge guard wins to prevent false confirmations
        merged.set(c.slotKey, { ...existing, hedged: true, explicitlyConfirmed: false });
      }
    }
    return Array.from(merged.values());
  } catch {
    return deterministic;
  }
}

function buildDeterministicReply(ctx: AgentReplyContext, unresolved: ChecklistSlot[]): string {
  const lang = ctx.task.targetLanguage;
  const next = unresolved[0];

  if (unresolved.length === 0) {
    switch (lang) {
      case "zh-CN": return `太感谢了！${ctx.task.requesterName}需要的所有信息都已确认，祝您愉快！`;
      case "zh-TW": return `太感謝了！${ctx.task.requesterName}需要的所有資訊都已確認，祝您愉快！`;
      case "ja-JP": return `ありがとうございます。${ctx.task.requesterName}様の確認事項がすべて揃いました。失礼いたします。`;
      case "ko-KR": return `감사합니다. ${ctx.task.requesterName}님의 모든 확인 사항이 완료되었습니다. 좋은 하루 보내세요.`;
      case "es-US": return `Muchas gracias. Ya tengo todos los detalles confirmados para ${ctx.task.requesterName}.`;
      case "fr-FR": return `Merci beaucoup ! Tous les détails sont confirmés pour ${ctx.task.requesterName}. Bonne journée.`;
      case "de-DE": return `Vielen Dank! Alle Angaben für ${ctx.task.requesterName} sind bestätigt. Schönen Tag noch.`;
      case "it-IT": return `Grazie mille! Tutti i dettagli sono confermati per ${ctx.task.requesterName}. Buona giornata.`;
      case "pt-BR": return `Muito obrigado! Todos os detalhes estão confirmados para ${ctx.task.requesterName}.`;
      case "hi-IN": return `बहुत धन्यवाद! ${ctx.task.requesterName} के लिए सभी विवरण कन्फर्म हो गए हैं।`;
      case "vi-VN": return `Cảm ơn rất nhiều! Tất cả thông tin cho ${ctx.task.requesterName} đã được xác nhận.`;
      default: return `Thank you so much! I have all required details confirmed for ${ctx.task.requesterName}. Have a great day.`;
    }
  }

  if (ctx.appliedWhisper) {
    if (lang === "zh-CN") return `好的，${ctx.task.requesterName}刚才更新了要求，请帮我们明确确认${next.label}。`;
    if (lang === "zh-TW") return `好的，${ctx.task.requesterName}剛才更新了要求，請幫我們明確確認${next.label}。`;
    if (lang === "ja-JP") return `承知しました。${ctx.task.requesterName}様より要望の更新がありましたので、${next.label}を正確にご確認いただけますか。`;
    if (lang === "es-US") return `Entendido. ${ctx.task.requesterName} actualizó su preferencia; por favor confirme ${next.label}.`;
    if (lang === "fr-FR") return `C'est noté. ${ctx.task.requesterName} a mis à jour sa préférence : pouvez-vous confirmer ${next.label} ?`;
    return `Got it, thanks. ${ctx.task.requesterName} just updated the preference: ${summarizeWhisperForTarget(ctx.appliedWhisper.text)}. Could you confirm ${next.label.toLowerCase()}?`;
  }

  if (ctx.purpose === "short_notice") {
    switch (lang) {
      case "zh-CN": return `感谢回复。请问${ctx.task.requesterName}的原定预约时间是否确定不变，还是需要具体调整？`;
      case "zh-TW": return `感謝回覆。請問${ctx.task.requesterName}的原定預約時間是否確定不變，還是需要具體調整？`;
      case "ja-JP": return `ありがとうございます。${ctx.task.requesterName}様のご予約は元の時刻のままで確定でしょうか。`;
      case "es-US": return `Gracias. Para confirmar, ¿la cita original de ${ctx.task.requesterName} sigue en pie sin cambios?`;
      case "fr-FR": return `Merci. Pour être sûr, le rendez-vous initial de ${ctx.task.requesterName} est-il toujours maintenu ?`;
      default: return `Thank you for the update. Just to be completely sure for ${ctx.task.requesterName}, is the original appointment still confirmed as scheduled, or is there a specific time change?`;
    }
  }

  switch (lang) {
    case "zh-CN": return `好的，那方便再帮我确认一下${next.label}吗？`;
    case "zh-TW": return `好的，那方便再幫我確認一下${next.label}嗎？`;
    case "ja-JP": return `ありがとうございます。あと${next.label}だけ確認できますか？`;
    case "ko-KR": return `네, 감사합니다. 그럼 ${next.label}만 한 번 확인해 주실 수 있을까요?`;
    case "es-US": return `Perfecto, gracias. ¿Me confirma también ${next.label}?`;
    case "fr-FR": return `Super, merci. Vous pouvez me confirmer ${next.label} ?`;
    case "de-DE": return `Super, danke. Könnten Sie mir noch ${next.label} bestätigen?`;
    case "it-IT": return `Perfetto, grazie. Mi conferma anche ${next.label}?`;
    case "pt-BR": return `Ótimo, obrigado. Pode me confirmar ${next.label}?`;
    case "hi-IN": return `बढ़िया, धन्यवाद। क्या आप ${next.label} भी बता सकते हैं?`;
    case "vi-VN": return `Vâng, cảm ơn. Bạn xác nhận giúp ${next.label} nhé?`;
    default:
      if (next.status === "ambiguous") {
        return `Got it, thanks. Just so I write down the right number for ${next.label.toLowerCase()}, what's the exact final answer?`;
      }
      if (next.status === "conflict") {
        return `Wait, quick check on ${next.label.toLowerCase()}. Earlier I heard ${next.confirmedValue}, and just now ${next.proposedChange}. Which one is right?`;
      }
      return `Got it! Quick question on ${next.label.toLowerCase()}: ${next.requirement}?`;
  }
}

function summarizeWhisperForTarget(raw: string): string {
  if (/周|晚|推迟|改|明天|小时|点/.test(raw)) {
    return "they can be flexible on a slightly later slot if needed";
  }
  if (/价格|预算|加价|费用|总价|美元|\$/.test(raw)) {
    return "they need the exact all-in total price including any surcharge";
  }
  if (/取消|改期/.test(raw)) {
    return "they need the exact cancellation window and fee confirmed";
  }
  return raw.slice(0, 120);
}

/**
 * Asynchronous translation helper for the browser console.
 * IMPORTANT: never awaited on the phone TTS critical path.
 */
export async function translateForConsole(
  env: Env,
  text: string,
  fromLang: string,
  toLang: string
): Promise<string> {
  if (!text.trim() || fromLang === toLang) {
    return text;
  }

  const resp = await fetchWithKeyFailover(
    env,
    {
      model: env.LLM_MODEL || "qwen/qwen3.8-27b",
      temperature: 0.1,
      max_tokens: 450,
      messages: [
        {
          role: "system",
          content: `Translate the text concisely from ${fromLang} to ${toLang}. Output only the translation with no quotes, tags, or notes.`,
        },
        { role: "user", content: text },
      ],
    },
    3000
  );

  if (resp) {
    try {
      const json = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const out = stripThinkTags(json.choices?.[0]?.message?.content ?? "");
      if (out) return out;
    } catch {
      // Fall through to compact offline tag
    }
  }

  return `[${toLang}] ${text}`;
}
