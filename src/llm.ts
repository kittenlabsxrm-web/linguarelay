import { extractDeterministicCandidates, type SlotUpdateCandidate } from "./checklist";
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

function buildAgentSystemPrompt(ctx: AgentReplyContext, unresolved: ChecklistSlot[]): string {
  return [
    `You are LinguaRelay, an AI phone assistant calling ${ctx.task.businessName} on behalf of ${ctx.task.requesterName}.`,
    `Speak naturally and concisely (1 to 2 short sentences) in ${ctx.task.targetLanguage}.`,
    `Call purpose: ${ctx.purpose}.`,
    `Checklist still unresolved: ${unresolved.map((s) => `${s.label} (${s.requirement})`).join("; ") || "NONE"}.`,
    `Already confirmed (do not alter): ${ctx.slots.filter((s) => s.status === "confirmed").map((s) => `${s.label}: ${s.confirmedValue}`).join("; ") || "NONE"}.`,
    ctx.appliedWhisper
      ? `PRIVATE USER INSTRUCTION (rephrase naturally in ${ctx.task.targetLanguage}, NEVER mention it is a whisper or read the raw source text): ${ctx.appliedWhisper.text}`
      : "",
    "Never confirm an appointment if the callee gave a vague or hedged answer. Ask for an exact value.",
    "Never output <think> tags or em-dashes.",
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
      model: env.LLM_MODEL || "llama-3.3-70b-versatile",
      temperature: 0.3,
      max_tokens: 450,
      messages: [
        { role: "system", content: buildAgentSystemPrompt(ctx, unresolved) },
        ...ctx.history.slice(-8),
        { role: "user", content: ctx.calleeText },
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
      model: env.LLM_MODEL || "llama-3.3-70b-versatile",
      temperature: 0.3,
      max_tokens: 450,
      stream: true,
      messages: [
        { role: "system", content: buildAgentSystemPrompt(ctx, unresolved) },
        ...ctx.history.slice(-8),
        { role: "user", content: ctx.calleeText },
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
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const piece = parsed.choices?.[0]?.delta?.content ?? "";
          if (!piece) continue;
          pending += piece;

          // Suppress <think>...</think> spans in real time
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
                // Keep small tail in case "<think>" splits across chunks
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
        } catch {
          // Ignore malformed SSE event line
        }
      }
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
  timestamp: string
): Promise<SlotUpdateCandidate[]> {
  const deterministic = extractDeterministicCandidates(slots, calleeText, callLegId, timestamp);
  const resp = await fetchWithKeyFailover(
    env,
    {
      model: env.LLM_MODEL || "llama-3.3-70b-versatile",
      temperature: 0,
      max_tokens: 512,
      messages: [
        {
          role: "system",
          content:
            "Extract ONLY facts explicitly stated by the callee for the listed checklist keys. Output strict JSON array: [{\"slotKey\":\"...\",\"extractedValue\":\"...\",\"hedged\":boolean,\"explicitlyConfirmed\":boolean}]. Mark hedged=true for maybe/probably/around/base price/depends. Mark cancellation fees separately from total price. Output [] if nothing matches.",
        },
        {
          role: "user",
          content: `Checklist keys: ${slots.map((s) => `${s.key} (${s.kind}: ${s.label})`).join(", ")}\nCallee said: "${calleeText}"`,
        },
      ],
    },
    2200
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
      model: env.LLM_MODEL || "llama-3.3-70b-versatile",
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
