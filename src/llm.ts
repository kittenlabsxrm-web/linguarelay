import type { ChecklistSlot, Env, TaskCard, WhisperCommand } from "./types";

export const LATENCY_FILLER_PHRASES: Record<string, string> = {
  "en-US": "One moment while I check those details.",
  "zh-CN": "请稍等一下，我确认一下信息。",
  "ja-JP": "確認しておりますので、少々お待ちください。",
  "es-US": "Un momento mientras confirmo esos detalles.",
  "ko-KR": "잠시만 기다려 주세요. 내용을 확인하고 있습니다.",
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
 * Generates the next spoken reply for the target language.
 * Falls back cleanly to a deterministic response when LLM_API_KEY is not configured
 * or when the upstream request exceeds the latency timeout.
 */
export async function generateAgentReply(
  env: Env,
  ctx: AgentReplyContext
): Promise<{ text: string; usedFallback: boolean }> {
  const unresolved = ctx.slots.filter((s) => s.status !== "confirmed");

  if (!env.LLM_API_KEY || !env.LLM_API_URL) {
    return {
      text: buildDeterministicReply(ctx, unresolved),
      usedFallback: true,
    };
  }

  const systemPrompt = [
    `You are LinguaRelay, an AI phone assistant calling ${ctx.task.businessName} on behalf of ${ctx.task.requesterName}.`,
    `Speak naturally and concisely (1 to 2 short sentences) in ${ctx.task.targetLanguage}.`,
    `Call purpose: ${ctx.purpose}.`,
    `Checklist still unresolved: ${unresolved.map((s) => `${s.label} (${s.requirement})`).join("; ") || "NONE"}.`,
    `Already confirmed (do not alter): ${ctx.slots.filter((s) => s.status === "confirmed").map((s) => `${s.label}: ${s.confirmedValue}`).join("; ") || "NONE"}.`,
    ctx.appliedWhisper
      ? `PRIVATE USER INSTRUCTION (rephrase naturally in ${ctx.task.targetLanguage}, NEVER mention it is a whisper or read the raw source text): ${ctx.appliedWhisper.text}`
      : "",
    "Never confirm an appointment if the callee gave a vague or hedged answer. Ask for an exact value.",
    "Never use em-dashes.",
  ]
    .filter(Boolean)
    .join("\n");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    const resp = await fetch(env.LLM_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.LLM_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.LLM_MODEL || "llama-3.3-70b-versatile",
        temperature: 0.3,
        max_tokens: 140,
        messages: [
          { role: "system", content: systemPrompt },
          ...ctx.history.slice(-8),
          { role: "user", content: ctx.calleeText },
        ],
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      return { text: buildDeterministicReply(ctx, unresolved), usedFallback: true };
    }
    const json = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = json.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return { text: buildDeterministicReply(ctx, unresolved), usedFallback: true };
    }
    return { text: content.replaceAll("\u2014", "-"), usedFallback: false };
  } catch {
    return {
      text: buildDeterministicReply(ctx, unresolved),
      usedFallback: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

function buildDeterministicReply(ctx: AgentReplyContext, unresolved: ChecklistSlot[]): string {
  if (ctx.appliedWhisper) {
    const nextSlot = unresolved[0];
    const followQuestion = nextSlot
      ? ` Also, could you confirm ${nextSlot.label.toLowerCase()}?`
      : " If that works, could you confirm everything clearly?";
    return `Got it, thanks. ${ctx.task.requesterName} just updated the preference: ${summarizeWhisperForTarget(ctx.appliedWhisper.text)}.${followQuestion}`;
  }

  if (ctx.purpose === "short_notice") {
    return `Thank you for the update. Just to be completely sure for ${ctx.task.requesterName}, is the original appointment still confirmed as scheduled, or is there a specific time change?`;
  }

  if (unresolved.length === 0) {
    return `Thank you so much! I have all required details confirmed for ${ctx.task.requesterName}. Have a great day.`;
  }

  const next = unresolved[0];
  if (next.status === "ambiguous") {
    return `Thanks for mentioning that. Just to make sure we record the exact detail correctly for ${next.label.toLowerCase()}, could you confirm the final specific answer?`;
  }
  if (next.status === "conflict") {
    return `I want to double-check a small discrepancy regarding ${next.label.toLowerCase()}. Earlier we noted ${next.confirmedValue}, and now I heard ${next.proposedChange}. Which one should we record?`;
  }
  return `Thanks! Next, could you help confirm ${next.label.toLowerCase()}: ${next.requirement}?`;
}

function summarizeWhisperForTarget(raw: string): string {
  // Keep deterministic fallback concise and English-safe for cross-language demos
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

  if (env.LLM_API_KEY && env.LLM_API_URL) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const resp = await fetch(env.LLM_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.LLM_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: env.LLM_MODEL || "llama-3.3-70b-versatile",
          temperature: 0.1,
          max_tokens: 120,
          messages: [
            {
              role: "system",
              content: `Translate the text concisely from ${fromLang} to ${toLang}. Output only the translation with no quotes or notes.`,
            },
            { role: "user", content: text },
          ],
        }),
        signal: controller.signal,
      });
      if (resp.ok) {
        const json = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const out = json.choices?.[0]?.message?.content?.trim();
        if (out) return out.replaceAll("\u2014", "-");
      }
    } catch {
      // Fall through to compact offline tag
    } finally {
      clearTimeout(timer);
    }
  }

  return `[${toLang}] ${text}`;
}
