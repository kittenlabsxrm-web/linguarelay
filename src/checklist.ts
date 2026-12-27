import type {
  ChecklistSlot,
  ShortNoticeOutcome,
  ShortNoticePolicy,
  TaskCard,
  WhisperCommand,
  WhisperPriority,
} from "./types";

export interface TaskPreset {
  id: string;
  title: string;
  businessName: string;
  budgetCapUsd: number | null;
  slots: Array<{
    key: string;
    label: string;
    requirement: string;
    kind: ChecklistSlot["kind"];
  }>;
}

export const TASK_PRESETS: TaskPreset[] = [
  {
    id: "pet-grooming",
    title: "Dog Bath & Grooming Appointment",
    businessName: "Paws & Suds Grooming",
    budgetCapUsd: 80,
    slots: [
      {
        key: "appointment_time",
        label: "Thursday Afternoon Slot",
        requirement: "Confirm an exact date and time on Thursday afternoon",
        kind: "time",
      },
      {
        key: "large_dog_accepted",
        label: "Large Dog Accepted",
        requirement: "Confirm they accept a 65 lb Golden Retriever",
        kind: "boolean",
      },
      {
        key: "total_price",
        label: "Total Price <= $80",
        requirement: "Confirm total price including any large-dog surcharge is at most $80",
        kind: "price",
      },
      {
        key: "cancellation_policy",
        label: "Cancellation Policy",
        requirement: "Confirm the cancellation notice window and any fee",
        kind: "policy",
      },
    ],
  },
  {
    id: "auto-service",
    title: "Brake & Oil Checkup",
    businessName: "Bayview Auto Care",
    budgetCapUsd: 160,
    slots: [
      {
        key: "appointment_time",
        label: "Friday Morning Slot",
        requirement: "Confirm exact drop-off time on Friday morning",
        kind: "time",
      },
      {
        key: "total_price",
        label: "All-in Quote <= $160",
        requirement: "Confirm parts and labor total is at most $160",
        kind: "price",
      },
      {
        key: "loaner_wait",
        label: "Turnaround Time",
        requirement: "Confirm same-day completion time",
        kind: "time",
      },
      {
        key: "cancellation_policy",
        label: "Reschedule Policy",
        requirement: "Confirm reschedule rules without fee",
        kind: "policy",
      },
    ],
  },
  {
    id: "restaurant-booking",
    title: "Quiet Indoor Dinner Table",
    businessName: "Cedar Table Bistro",
    budgetCapUsd: null,
    slots: [
      {
        key: "appointment_time",
        label: "Saturday 7:00 PM Table",
        requirement: "Confirm exact reservation time for 4 guests",
        kind: "time",
      },
      {
        key: "seating_type",
        label: "Indoor Quiet Seating",
        requirement: "Confirm indoor table away from the bar",
        kind: "boolean",
      },
      {
        key: "dietary_note",
        label: "Nut-Free Accommodation",
        requirement: "Confirm kitchen can handle a severe peanut allergy",
        kind: "policy",
      },
      {
        key: "cancellation_policy",
        label: "Hold / No-Show Fee",
        requirement: "Confirm grace period and any cancellation fee",
        kind: "policy",
      },
    ],
  },
];

export const LANGUAGE_OPTIONS = [
  { code: "en-US", label: "English (US)" },
  { code: "zh-CN", label: "中文 (简体 / Mandarin)" },
  { code: "zh-TW", label: "中文 (繁體 / Taiwan)" },
  { code: "ja-JP", label: "日本語 (Japanese)" },
  { code: "ko-KR", label: "한국어 (Korean)" },
  { code: "es-US", label: "Español (Spanish)" },
  { code: "fr-FR", label: "Français (French)" },
  { code: "de-DE", label: "Deutsch (German)" },
  { code: "it-IT", label: "Italiano (Italian)" },
  { code: "pt-BR", label: "Português (Brazil)" },
  { code: "hi-IN", label: "हिन्दी (Hindi)" },
  { code: "vi-VN", label: "Tiếng Việt (Vietnamese)" },
];

export const SUPPORTED_LANGUAGE_CODES = new Set(LANGUAGE_OPTIONS.map((l) => l.code));

export function createPresetSlots(presetId: string, nowIso = new Date().toISOString()): ChecklistSlot[] {
  const preset = TASK_PRESETS.find((p) => p.id === presetId) ?? TASK_PRESETS[0];
  return preset.slots.map((s) => ({
    id: `slot_${s.key}`,
    key: s.key,
    label: s.label,
    requirement: s.requirement,
    kind: s.kind,
    status: "unasked",
    confirmedValue: null,
    evidenceQuote: null,
    evidenceSpeaker: null,
    evidenceTimestamp: null,
    evidenceCallLegId: null,
    proposedChange: null,
    conflictHistory: [],
    updatedAt: nowIso,
  }));
}

export function createCustomSlot(
  input: { key?: string; label: string; requirement?: string; kind?: ChecklistSlot["kind"] },
  nowIso = new Date().toISOString()
): ChecklistSlot {
  const key = (input.key || input.label)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "")
    .slice(0, 32) || `slot_${Date.now()}`;
  return {
    id: `slot_${key}`,
    key,
    label: input.label.trim(),
    requirement: (input.requirement || input.label).trim(),
    kind: input.kind ?? "custom",
    status: "unasked",
    confirmedValue: null,
    evidenceQuote: null,
    evidenceSpeaker: null,
    evidenceTimestamp: null,
    evidenceCallLegId: null,
    proposedChange: null,
    conflictHistory: [],
    updatedAt: nowIso,
  };
}

const HEDGE_PATTERNS = [
  /\b(maybe|probably|possibly|might|should be fine|should work|around|roughly|approximately|i think|not sure|depends|check later|tentative|base price|starting at|before tax|plus fee|surcharge depends|cannot guarantee)\b/i,
  /(可能|大概|差不多|应该可以|不确定|看情况|基础价|起步价|另外算|还没定|應該可以|不確定|看情況|基礎價|另計|還沒定)/,
  /(たぶん|おそらく|くらい|基本料金|別料金|未定|確認が必要|毛質によ|別途|分かりません)/,
  /\b(tal vez|quiz[aá]s|probablemente|aproximadamente|precio base|depende|m[aá]s cargo|no estoy seguro|por confirmar)\b/i,
  /(아마|대략|기본 요금|추가 요금|달라질 수|미정|확인이 필요|확실하지)/,
  /\b(peut[- ]être|probablement|environ|prix de base|dépend|supplément|incertain|à confirmer)\b/i,
  /\b(vielleicht|wahrscheinlich|ungefähr|basispreis|hängt ab|aufpreis|unklar|nicht sicher)\b/i,
  /\b(forse|probabilmente|circa|prezzo base|dipende|supplemento|non sono sicuro)\b/i,
  /\b(talvez|provavelmente|aproximadamente|preço base|depende|adicional|não tenho certeza)\b/i,
  /(शायद|लगभग|मूल कीमत|अतिरिक्त शुल्क|निर्भर|पक्का नहीं)/,
  /(có thể|khoảng|giá cơ bản|tùy thuộc|chưa chắc)/i,
];

const CONFIRM_PATTERNS = [
  /\b(confirm|confirmed|booked|reserved|yes,? we (do|can|accept|have)|total is|all-in|includes|including|exact|we accept large dogs|no fee|free cancellation|24 hours?|48 hours?|12 hours?)\b/i,
  /(确认|已预约|没问题|可以|包含|全包|总价|总共|行吧|那就|定在|我们也接|能接|可以接|不要钱|免费|免费取消|小时前|確認|已預約|沒問題|總價|總共|免費取消|小時前)/,
  /(確定|承りました|大丈夫|可能|合計|税込|無料|キャンセル無料|時間前)/,
  /\b(confirmado|confirmamos|reservado|aceptamos|total es|incluye|cancelaci[oó]n gratis|sin cargo|24 horas)\b/i,
  /(확정|예약|가능합니다|총액|포함|무료 취소|24시간)/,
  /\b(confirmé|confirmons|réservé|acceptons|total est|tout compris|annulation gratuite|24 heures)\b/i,
  /\b(bestätigt|bestätigen|reserviert|akzeptieren|gesamtpreis|inklusive|kostenlose stornierung|24 stunden)\b/i,
  /\b(confermato|confermiamo|prenotato|accettiamo|totale è|tutto incluso|cancellazione gratuita|24 ore)\b/i,
  /\b(confirmado|confirmamos|reservado|aceitamos|total é|tudo incluído|cancelamento gratuito|24 horas)\b/i,
  /(पुष्टि|कन्फर्म|बुकिंग|कुल|शामिल|मुफ्त रद्दीकरण|24 घंटे)/,
  /(xác nhận|đã đặt|chấp nhận|tổng cộng|bao gồm|hủy miễn phí|24 giờ)/i,
];

const NEGATIVE_PATTERNS = [
  /\b(don't accept|do not accept|no large dogs|fully booked|no availability|cannot do|can't do|unavailable|closed)\b/i,
  /(不接受|约满了|没有位置|做不了|关门)/,
];

export function isHedgedLanguage(text: string): boolean {
  return HEDGE_PATTERNS.some((re) => re.test(text));
}

export interface SlotUpdateCandidate {
  slotKey: string;
  speaker: "agent" | "callee" | "user_whisper";
  quote: string;
  extractedValue: string;
  hedged?: boolean;
  explicitlyConfirmed?: boolean;
  timestamp: string;
  callLegId: string;
}

/**
 * Deterministic evidence-backed slot reconciliation.
 * Rules:
 * 1. Only callee evidence can mark a slot confirmed or ambiguous. User whispers never count as confirmation.
 * 2. Hedged wording (probably, maybe, around, base price, starting at) forces status = "ambiguous".
 * 3. Contradicting an already-confirmed value on a follow-up forces status = "conflict" instead of silently overwriting.
 */
export function applyEvidenceToSlot(
  slot: ChecklistSlot,
  candidate: SlotUpdateCandidate
): ChecklistSlot {
  if (candidate.speaker !== "callee") {
    return slot;
  }
  const quote = candidate.quote.trim();
  if (!quote) {
    return slot;
  }

  const hedged = candidate.hedged ?? isHedgedLanguage(quote);
  const confirmed = !hedged && (candidate.explicitlyConfirmed ?? true);

  if (!confirmed) {
    return {
      ...slot,
      status: slot.status === "confirmed" ? "conflict" : "ambiguous",
      proposedChange: candidate.extractedValue,
      evidenceQuote: quote,
      evidenceSpeaker: "callee",
      evidenceTimestamp: candidate.timestamp,
      evidenceCallLegId: candidate.callLegId,
      updatedAt: candidate.timestamp,
    };
  }

  if (
    slot.status === "confirmed" &&
    slot.confirmedValue &&
    !valuesAgree(slot.kind, slot.confirmedValue, candidate.extractedValue)
  ) {
    return {
      ...slot,
      status: "conflict",
      proposedChange: candidate.extractedValue,
      conflictHistory: [
        ...slot.conflictHistory,
        {
          previousValue: slot.confirmedValue,
          previousQuote: slot.evidenceQuote ?? "",
          newValue: candidate.extractedValue,
          newQuote: quote,
          timestamp: candidate.timestamp,
        },
      ],
      evidenceQuote: quote,
      evidenceSpeaker: "callee",
      evidenceTimestamp: candidate.timestamp,
      evidenceCallLegId: candidate.callLegId,
      updatedAt: candidate.timestamp,
    };
  }

  return {
    ...slot,
    status: "confirmed",
    confirmedValue: candidate.extractedValue,
    evidenceQuote: quote,
    evidenceSpeaker: "callee",
    evidenceTimestamp: candidate.timestamp,
    evidenceCallLegId: candidate.callLegId,
    proposedChange: null,
    updatedAt: candidate.timestamp,
  };
}

function normalizeValue(v: string): string {
  return v.toLowerCase().replace(/\s+/g, " ").trim();
}

function normalizeBooleanPolarity(v: string): "yes" | "no" | null {
  const trimmed = v.trim();
  if (
    /\b(no|nope|not accepted|don't accept|do not accept|cannot|can't|unable|decline|refuse)\b/i.test(
      trimmed
    ) ||
    /^(不|不能|不接|不行|没法)/.test(trimmed)
  ) {
    // Allow positive phrase "no problem" without treating it as negative
    if (/\bno problem\b/i.test(trimmed) && !/\b(not accepted|cannot|can't|decline|refuse)\b/i.test(trimmed)) {
      return "yes";
    }
    return "no";
  }
  if (
    /\b(yes|yeah|yep|sure|ok|okay|accept|accepted|confirmed|true|welcome|happy to|no problem)\b/i.test(
      trimmed
    ) ||
    /^(可以|接受|没问题|行|是的|好|能接)/.test(trimmed)
  ) {
    return "yes";
  }
  return null;
}

function extractWeekday(v: string): string | null {
  const en = v.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
  if (en) return en[1].toLowerCase();
  const zh = v.match(/周([一二三四五六日天])/);
  if (zh) return `周${zh[1] === "天" ? "日" : zh[1]}`;
  return null;
}

function hasClockTime(v: string): boolean {
  return /\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\b\d{1,2}:\d{2}\b|\d{1,2}\s*点/i.test(v);
}

function isTimeRefinement(existing: string, incoming: string): boolean {
  if (hasClockTime(existing) || !hasClockTime(incoming)) return false;
  const dayA = extractWeekday(existing);
  const dayB = extractWeekday(incoming);
  return dayA === null || dayB === null || dayA === dayB;
}

function valuesAgree(kind: ChecklistSlot["kind"], existing: string, incoming: string): boolean {
  if (normalizeValue(existing) === normalizeValue(incoming)) return true;
  if (kind === "boolean") {
    const a = normalizeBooleanPolarity(existing);
    const b = normalizeBooleanPolarity(incoming);
    if (a !== null && b !== null && a === b) return true;
  }
  if (kind === "time" && isTimeRefinement(existing, incoming)) {
    return true;
  }
  return false;
}

/**
 * Rule-based deterministic extractor so local simulations and zero-key runs
 * enforce strict quote-to-slot grounding.
 */
export function extractDeterministicCandidates(
  slots: ChecklistSlot[],
  calleeText: string,
  callLegId: string,
  timestamp: string
): SlotUpdateCandidate[] {
  const candidates: SlotUpdateCandidate[] = [];
  const text = calleeText.trim();
  if (!text) return candidates;

  const hedged = isHedgedLanguage(text);
  const hasConfirmSignal = CONFIRM_PATTERNS.some((re) => re.test(text));
  const hasNegativeSignal = NEGATIVE_PATTERNS.some((re) => re.test(text));

  for (const slot of slots) {
    // Appointment time / slot matching (12 languages)
    if (
      slot.kind === "time" &&
      /(monday|tuesday|wednesday|thursday|friday|saturday|sunday|\d{1,2}(:\d{2})?\s?(am|pm)|same[- ]day|shift|delay|later|push|周[一二三四五六日天]|週[一二三四五六日天]|星期[一二三四五六日天]|上午|下午|\d{1,2}\s?[点點]|[月火水木金土日]曜|午前|午後|\d{1,2}\s?時|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|월요일|화요일|수요일|목요일|금요일|토요일|일요일|오전|오후|\d{1,2}\s?시|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica|segunda|terça|quarta|quinta|sexta|sábado|thứ năm|thứ sáu|chiều|\d{1,2}\s?giờ)/i.test(
        text
      )
    ) {
      const timeMatch = text.match(
        /((monday|tuesday|wednesday|thursday|friday|saturday|sunday)[^.,;!?]{0,24})|(\d{1,2}(:\d{2})?\s?(am|pm))|([月火水木金土日]曜[^。、,.]{0,12})|([周週][一二三四五六日天][^，。,]{0,10})|((lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|jeudi|viernes|donnerstag|gioved[iì]|quinta)[^.,;!?]{0,24})|([월화수목금토일]요일[^.,;!?]{0,12})|(thứ\s+\S+[^.,;!?]{0,16})/i
      );
      const value = timeMatch ? timeMatch[0].trim() : text.slice(0, 48);
      candidates.push({
        slotKey: slot.key,
        speaker: "callee",
        quote: text,
        extractedValue: value,
        hedged: hedged || (!hasConfirmSignal && /(maybe|probably|might|around|should|たぶん|可能|大概|tal vez|아마|peut[- ]être|vielleicht|forse|talvez|có thể)/i.test(text)),
        explicitlyConfirmed:
          !hedged &&
          (hasConfirmSignal || /\bat\s+\d{1,2}(:\d{2})?\s?(am|pm)\b/i.test(text)),
        timestamp,
        callLegId,
      });
    }

    // Price matching (12 languages; ignore cancellation fee-only sentences)
    const isCancellationFeeOnly =
      /(cancel(?:lation)?|reschedule|no[- ]show|取消|改期|キャンセル|cancelaci[oó]n|취소|annulation|stornierung|cancellazione|cancelamento|रद्दीकरण|hủy)/i.test(text) &&
      !/(total|all[- ]in|base price|quote|starting at|总价|总共|總價|總共|基础价|基礎價|合計|総額|基本料金|precio base|todo incluido|총액|기본 요금|tout compris|gesamtpreis|totale|tudo incluído|tổng cộng)/i.test(
        text
      );
    if (
      slot.kind === "price" &&
      !isCancellationFeeOnly &&
      /(\$\s?\d+|\d+\s?(dollars?|usd|€|eur|euros?|ドル|円|美元|元|d[oó]lares|달러|원|đô|đồng)|base price|total|quote|surcharge|总价|总共|總價|總共|基础价|基礎價|加价|加價|合計|総額|基本料金|追加料金|precio base|todo incluido|총액|기본 요금|추가 요금|tout compris|prix de base|gesamtpreis|basispreis|totale|prezzo base|tổng cộng|giá cơ bản)/i.test(
        text
      )
    ) {
      const priceMatch = text.match(/(\$\s?\d+(?:\.\d{2})?)|(€\s?\d+(?:\.\d{2})?)|(\d+\s?(?:dollars?|euros?|€|ドル|円|美元|d[oó]lares|달러|원|đô|đồng))/i);
      const explicitAllIn = /(all[- ]in|including|includes|包含|全包|共|合計|税込|todo incluido|포함|총액|tout compris|inklusive|tutto incluso|tudo incluído|bao gồm)/i.test(text);
      const isBaseOnly =
        /(base price|starting at|before|plus|extra|depends|基础价|基礎價|起步价|另外算|另計|看情况|基本料金|別途|毛質によ|precio base|depende|m[aá]s cargo|기본 요금|추가 요금|달라질 수|prix de base|dépend|basispreis|hängt ab|prezzo base|dipende|preço base|giá cơ bản|tùy thuộc)/i.test(
          text
        ) || (/(surcharge|追加料金|加价|加價|supplément|aufpreis|supplemento|adicional|phụ phí)/i.test(text) && !explicitAllIn);
      const value = priceMatch
        ? isBaseOnly
          ? `Base ${priceMatch[0]} (surcharge unclear)`
          : `${priceMatch[0]} total`
        : text.slice(0, 48);
      candidates.push({
        slotKey: slot.key,
        speaker: "callee",
        quote: text,
        extractedValue: value,
        hedged: hedged || isBaseOnly,
        explicitlyConfirmed: !hedged && !isBaseOnly && hasConfirmSignal && Boolean(priceMatch),
        timestamp,
        callLegId,
      });
    }

    // Boolean acceptance (12 languages; ignore pure pricing/surcharge mentions)
    const isBooleanAcceptanceContext =
      /(accept|allow|take|welcome|refuse|decline|don't accept|do not accept|no large dogs|cannot do|can't do|indoor|quiet|away from the bar|patio|available|reserved|接受|可以|没问题|沒問題|不接受|能接|也接|接大狗|大丈夫|可能|対応|ok|aceptamos|permitimos|가능|받습니다|acceptons|akzeptieren|accettiamo|aceitamos|chấp nhận)/i.test(
        text
      );
    if (
      slot.kind === "boolean" &&
      isBooleanAcceptanceContext &&
      /(large dog|golden|65\s?lb|big dog|indoor|quiet|away from the bar|patio|table|大型犬|金毛|室内|室內|安静|安靜|大きい犬|perros? grandes?|interior|대형견|실내|grands? chiens?|große hunde|cani di grossa taglia|cães grandes|chó lớn)/i.test(
        text
      )
    ) {
      const value = hasNegativeSignal
        ? "Not available / declined"
        : hedged
          ? "Unclear / tentative"
          : "Accepted";
      candidates.push({
        slotKey: slot.key,
        speaker: "callee",
        quote: text,
        extractedValue: value,
        hedged,
        explicitlyConfirmed: !hedged && (hasConfirmSignal || hasNegativeSignal),
        timestamp,
        callLegId,
      });
    }

    // Policy (12 languages)
    if (
      slot.kind === "policy" &&
      /(cancel|reschedule|no[- ]show|notice|fee|grace period|allergy|peanut|nut[- ]free|24[- ]hour|48[- ]hour|取消|改期|违约金|違約金|小时前|小時前|过敏|過敏|キャンセル|無料|時間前|アレルギー|cancelaci[oó]n|aviso|horas|취소|위약금|시간|annulation|heures|stornierung|stunden|cancellazione|ore|cancelamento|hủy|giờ)/i.test(
        text
      )
    ) {
      const isPolicyClear =
        /(24[- ]hour|48[- ]hour|12[- ]hour|no fee|free cancellation|\$\d+\s?fee|cannot guarantee|nut[- ]free|separate prep|免费取消|免費取消|24小时|24小時|48小时|48小時|キャンセル無料|24時間|48時間|無料|cancelaci[oó]n gratis|24 horas|무료 취소|24시간|annulation gratuite|24 heures|kostenlose stornierung|24 stunden|cancellazione gratuita|24 ore|cancelamento gratuito|hủy miễn phí|24 giờ)/i.test(
          text
        );
      const value = isPolicyClear ? text.slice(0, 72) : "Policy mentioned without clear terms";
      candidates.push({
        slotKey: slot.key,
        speaker: "callee",
        quote: text,
        extractedValue: value,
        hedged: hedged || !isPolicyClear,
        explicitlyConfirmed: !hedged && isPolicyClear,
        timestamp,
        callLegId,
      });
    }
  }

  return candidates;
}

export function reconcileSlotsFromUtterance(
  slots: ChecklistSlot[],
  speaker: "agent" | "callee" | "system",
  text: string,
  callLegId: string,
  timestamp: string
): ChecklistSlot[] {
  if (speaker !== "callee") {
    return slots;
  }
  const candidates = extractDeterministicCandidates(slots, text, callLegId, timestamp);
  if (candidates.length === 0) return slots;

  return slots.map((slot) => {
    const match = candidates.find((c) => c.slotKey === slot.key);
    if (!match) return slot;
    return applyEvidenceToSlot(slot, match);
  });
}

export function computeGapSummary(slots: ChecklistSlot[]) {
  const confirmed = slots.filter((s) => s.status === "confirmed").length;
  const ambiguous = slots.filter((s) => s.status === "ambiguous").length;
  const conflict = slots.filter((s) => s.status === "conflict").length;
  const unasked = slots.filter((s) => s.status === "unasked").length;
  const total = slots.length;
  return {
    confirmed,
    ambiguous,
    conflict,
    unasked,
    total,
    readyForCompletion: total > 0 && confirmed === total,
  };
}

export function buildScopedFollowupBrief(task: TaskCard, slots: ChecklistSlot[]) {
  const missing = slots.filter((s) => s.status !== "confirmed");
  if (missing.length === 0) {
    return {
      canFollowup: false,
      slotKeys: [],
      prompt: "All required checklist items are confirmed with callee evidence.",
      openingLine: "",
    };
  }

  const slotKeys = missing.map((s) => s.key);
  const itemsText = missing
    .map((s) => {
      if (s.status === "conflict") {
        return `${s.label} (conflicting answers: "${s.confirmedValue ?? "unknown"}" vs "${s.proposedChange ?? "new"}")`;
      }
      if (s.status === "ambiguous") {
        return `${s.label} (needs exact confirmation; previously unclear: "${s.proposedChange ?? s.evidenceQuote ?? "unclear"}")`;
      }
      return `${s.label} (not yet asked)`;
    })
    .join("; ");

  const confirmedKeep = slots
    .filter((s) => s.status === "confirmed")
    .map((s) => `${s.label}=${s.confirmedValue}`)
    .join(", ");

  const prompt = [
    `SCOPED FOLLOW-UP CALL for ${task.businessName}.`,
    `Confirm ONLY these ${missing.length} unresolved item(s): ${itemsText}.`,
    confirmedKeep
      ? `DO NOT modify already confirmed items: ${confirmedKeep}.`
      : "No items are finalized yet.",
    "Always disclose that you are an AI assistant calling back on behalf of the requester.",
  ].join(" ");

  const openingLine = `Hi, this is the AI assistant calling back briefly for ${task.requesterName} about our earlier call. We only need to confirm ${missing.length} quick detail${missing.length > 1 ? "s" : ""} without changing the rest of the booking: ${missing.map((m) => m.label).join(" and ")}.`;

  return {
    canFollowup: true,
    slotKeys,
    prompt,
    openingLine,
  };
}

export function enqueueWhisper(
  existing: WhisperCommand[],
  input: {
    id: string;
    text: string;
    nativeLanguage: string;
    priority: WhisperPriority;
    nowIso: string;
  }
): WhisperCommand[] {
  const updated = existing.map((w) => {
    if (
      input.priority === "normal" &&
      (w.status === "queued" || w.status === "waiting_turn")
    ) {
      return {
        ...w,
        status: "superseded" as const,
        note: "Superseded by newer whisper instruction",
        resolvedAt: input.nowIso,
      };
    }
    return w;
  });

  const next: WhisperCommand = {
    id: input.id,
    text: input.text.trim(),
    nativeLanguage: input.nativeLanguage,
    priority: input.priority,
    status: input.priority === "normal" ? "waiting_turn" : "applied",
    note:
      input.priority === "normal"
        ? "Queued privately for the next agent speaking window (never read verbatim)"
        : `Immediate control executed: ${input.priority}`,
    createdAt: input.nowIso,
    resolvedAt: input.priority === "normal" ? null : input.nowIso,
  };

  return [...updated, next];
}

export function consumePendingWhisper(
  existing: WhisperCommand[],
  nowIso: string
): { consumed: WhisperCommand | null; whispers: WhisperCommand[] } {
  const pendingIndex = existing.findIndex(
    (w) => w.priority === "normal" && (w.status === "queued" || w.status === "waiting_turn")
  );
  if (pendingIndex === -1) {
    return { consumed: null, whispers: existing };
  }
  const target = existing[pendingIndex];
  const applied: WhisperCommand = {
    ...target,
    status: "applied",
    note: "Applied into agent reasoning for this turn",
    resolvedAt: nowIso,
  };
  const whispers = existing.map((w, idx) => (idx === pendingIndex ? applied : w));
  return { consumed: applied, whispers };
}

export interface ShortNoticeEvalInput {
  policy: ShortNoticePolicy;
  callStatus: "completed" | "no_answer" | "busy" | "voicemail" | "failed";
  calleeText?: string;
  proposedShiftMinutes?: number | null;
}

/**
 * Evaluates a short-notice confirmation call.
 * Critical rule: unanswered/busy/voicemail/failed NEVER imply "original booking stands".
 */
export function evaluateShortNoticeOutcome(input: ShortNoticeEvalInput): ShortNoticePolicy {
  if (input.callStatus !== "completed") {
    return {
      ...input.policy,
      outcome: "unverified",
      proposedShiftMinutes: null,
      summary: `Unverified (${input.callStatus}): could not reach a live person. Do not assume the original appointment still stands.`,
    };
  }

  const text = (input.calleeText ?? "").trim();
  const parsedShift =
    input.proposedShiftMinutes ?? extractShiftMinutes(text);

  if (parsedShift !== null && parsedShift > 0) {
    if (parsedShift <= input.policy.maxShiftMinutes) {
      return {
        ...input.policy,
        outcome: "reconfirmed",
        proposedShiftMinutes: parsedShift,
        summary: `Reconfirmed with a +${parsedShift} min shift (within authorized ${input.policy.maxShiftMinutes} min limit).`,
      };
    }
    return {
      ...input.policy,
      outcome: "change_proposed",
      proposedShiftMinutes: parsedShift,
      summary: `Provider proposed a +${parsedShift} min shift, which exceeds your ${input.policy.maxShiftMinutes} min authorization. Waiting for your decision.`,
    };
  }

  const hedged = isHedgedLanguage(text);
  const confirmed = !hedged && CONFIRM_PATTERNS.some((re) => re.test(text));
  const outcome: ShortNoticeOutcome = confirmed ? "reconfirmed" : "unverified";

  return {
    ...input.policy,
    outcome,
    proposedShiftMinutes: null,
    summary: confirmed
      ? `Original appointment reconfirmed: "${text}"`
      : `Unable to confirm unambiguously from response: "${text || "no clear answer"}". Manual decision required.`,
  };
}

export function extractShiftMinutes(text: string): number | null {
  const minMatch = text.match(/\b(\d{1,3})\s*(min|mins|minutes?)\b/i);
  if (minMatch) return Number.parseInt(minMatch[1], 10);
  const hrMatch = text.match(/\b(\d(?:\.\d)?)\s*(hour|hours?|hr|hrs)\b/i);
  if (hrMatch) return Math.round(Number.parseFloat(hrMatch[1]) * 60);
  return null;
}

export function advanceTurnVersion(current: number): number {
  return Math.max(0, current) + 1;
}

export function isTurnCurrent(activeTurnVersion: number, startedTurnVersion: number): boolean {
  return activeTurnVersion === startedTurnVersion;
}

export function generatePairingPin(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const num = 1000 + (bytes[0] % 9000);
  return String(num);
}

/**
 * Detects standard IVR menus in callee speech and picks the best matching DTMF digit
 * for booking/appointment confirmation tasks.
 */
export function detectIvrMenuChoice(
  calleeText: string,
  _task?: TaskCard
): { digit: string; reason: string } | null {
  const text = calleeText.trim();
  if (!/(press|dial|hit)\s+[0-9#*]/i.test(text)) {
    return null;
  }

  const options: Array<{ digit: string; label: string }> = [];
  const pattern = /(?:press|dial|hit)\s+([0-9#*])\s+(?:for|to)\s+([^.,;!?]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    options.push({ digit: match[1], label: match[2].trim().toLowerCase() });
  }
  if (options.length === 0) return null;

  const preferredKeywords = [
    "appointment",
    "book",
    "booking",
    "reservation",
    "schedule",
    "service",
    "grooming",
    "front desk",
    "representative",
    "operator",
  ];
  for (const kw of preferredKeywords) {
    const found = options.find((opt) => opt.label.includes(kw));
    if (found) {
      return { digit: found.digit, reason: `Matched "${found.label}"` };
    }
  }
  return { digit: options[0].digit, reason: `Selected first menu option "${options[0].label}"` };
}

/**
 * Generates up to 3 context-aware quick-whisper buttons in the user's native language.
 */
export function buildDynamicQuickWhispers(
  task: TaskCard,
  slots: ChecklistSlot[],
  lastCalleeText: string
): Array<{ label: string; text: string }> {
  const isChinese = task.nativeLanguage.toLowerCase().startsWith("zh");
  const isJapanese = task.nativeLanguage.toLowerCase().startsWith("ja");
  const isSpanish = task.nativeLanguage.toLowerCase().startsWith("es");
  const isKorean = task.nativeLanguage.toLowerCase().startsWith("ko");
  const lower = (lastCalleeText || "").toLowerCase();

  const unresolved = slots.filter((s) => s.status !== "confirmed");
  const shift = extractShiftMinutes(lower);

  if (shift !== null && shift > 0) {
    if (isChinese) {
      return [
        { label: `同意推迟 ${shift} 分钟`, text: `可以接受推迟 ${shift} 分钟，请对方明确确认新时间。` },
        { label: "最多推迟 30 分钟", text: "最多只能推迟 30 分钟，否则请改问明天。" },
        { label: "拒绝并改明天", text: "时间太晚了，问下明天同一时间有没有空位。" },
      ];
    }
    return [
      { label: `Accept +${shift} min`, text: `Accept the ${shift}-minute shift and ask for the exact new time.` },
      { label: "Max +30 min only", text: "Only approve up to 30 minutes later; otherwise ask about tomorrow." },
      { label: "Move to tomorrow", text: "Decline the delay and ask if tomorrow at the same time is open." },
    ];
  }

  if (/(base price|surcharge|extra|depends|starting at)/i.test(lower)) {
    if (isChinese) {
      return [
        { label: "追问含加价总价", text: "必须确认包含大型犬附加费和税费后的最终总价。" },
        { label: "预算上限 $80", text: `如果总价超过 $${task.budgetCapUsd ?? 80} 就不要确认，先问有没有基础方案。` },
        { label: "顺便问取消规则", text: "同时请对方说明免费取消的最晚提前时间。" },
      ];
    }
    return [
      { label: "Ask all-in total", text: "Ask for the exact all-in total including any surcharge." },
      { label: `Cap at $${task.budgetCapUsd ?? 80}`, text: `Do not confirm if total exceeds $${task.budgetCapUsd ?? 80}.` },
      { label: "Ask cancel policy", text: "Also confirm the cancellation notice window and fee." },
    ];
  }

  if (unresolved.length > 0) {
    if (isChinese) {
      return unresolved.slice(0, 3).map((s) => ({
        label: `确认：${s.label.slice(0, 12)}`,
        text: `请帮我明确确认 ${s.label}：${s.requirement}`,
      }));
    }
    if (isJapanese) {
      return unresolved.slice(0, 3).map((s) => ({
        label: `確認: ${s.label.slice(0, 12)}`,
        text: `${s.label} を正確に確認してください: ${s.requirement}`,
      }));
    }
    if (isSpanish) {
      return unresolved.slice(0, 3).map((s) => ({
        label: `Confirmar: ${s.label.slice(0, 14)}`,
        text: `Por favor confirma exactamente ${s.label}: ${s.requirement}`,
      }));
    }
    if (isKorean) {
      return unresolved.slice(0, 3).map((s) => ({
        label: `확인: ${s.label.slice(0, 12)}`,
        text: `${s.label} 항목을 정확히 확인해 주세요: ${s.requirement}`,
      }));
    }
    return unresolved.slice(0, 3).map((s) => ({
      label: `Ask ${s.label.slice(0, 16)}`,
      text: `Please confirm ${s.label}: ${s.requirement}`,
    }));
  }

  if (isChinese) {
    return [
      { label: "复述全部确认项", text: "请简要复述所有已确认时间、总价和取消规则后礼貌挂断。" },
      { label: "感谢并结束", text: "信息齐全了，礼貌感谢并结束通话。" },
    ];
  }
  return [
    { label: "Read back details", text: "Read back the confirmed time, total price, and cancellation policy." },
    { label: "Thank and close", text: "Everything is confirmed. Thank them politely and end the call." },
  ];
}

const REPORTED_LANG_MAP: Record<string, string> = {
  en: "en-US",
  "en-us": "en-US",
  "en-gb": "en-US",
  zh: "zh-CN",
  "zh-cn": "zh-CN",
  "zh-hans": "zh-CN",
  "zh-sg": "zh-CN",
  "zh-tw": "zh-TW",
  "zh-hk": "zh-TW",
  "zh-hant": "zh-TW",
  ja: "ja-JP",
  "ja-jp": "ja-JP",
  ko: "ko-KR",
  "ko-kr": "ko-KR",
  es: "es-US",
  "es-us": "es-US",
  "es-es": "es-US",
  "es-mx": "es-US",
  fr: "fr-FR",
  "fr-fr": "fr-FR",
  de: "de-DE",
  "de-de": "de-DE",
  it: "it-IT",
  "it-it": "it-IT",
  pt: "pt-BR",
  "pt-br": "pt-BR",
  hi: "hi-IN",
  "hi-in": "hi-IN",
  vi: "vi-VN",
  "vi-vn": "vi-VN",
};

/**
 * Detects spoken language from Twilio's reported BCP-47 tag and deterministic
 * script/lexical cues. Returns null for short ambiguous utterances (for example "OK").
 */
export function detectSpokenLanguage(text: string, reportedLang?: string): string | null {
  if (reportedLang) {
    const key = reportedLang.trim().toLowerCase();
    const direct = REPORTED_LANG_MAP[key];
    if (direct && key !== "multi") return direct;
    const prefix = key.split("-")[0];
    if (prefix && prefix !== "multi" && REPORTED_LANG_MAP[prefix]) {
      return REPORTED_LANG_MAP[prefix];
    }
  }

  const trimmed = text.trim();
  if (!trimmed) return null;

  if (/[\u3040-\u30ff]/.test(trimmed)) return "ja-JP";
  if (/[\uac00-\ud7af]/.test(trimmed)) return "ko-KR";
  if (/[\u0900-\u097f]/.test(trimmed)) return "hi-IN";
  if (/[\u4e00-\u9fff]/.test(trimmed)) {
    const tradMatches = trimmed.match(/[這預約價格時間請問嗎確認費用週點號撥]/g) ?? [];
    return tradMatches.length >= 2 ? "zh-TW" : "zh-CN";
  }
  if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(trimmed)) {
    return "vi-VN";
  }

  const lower = trimmed.toLowerCase();
  if (/\b(hola|gracias|confirmamos|podr[ií]a|buenas|cita|jueves|viernes|d[oó]lares|todo incluido)\b/.test(lower)) {
    return "es-US";
  }
  if (/\b(bonjour|merci|confirm[eé]|nous|acceptons|rendez-vous|jeudi|heures|annulation|gratuite)\b/.test(lower)) {
    return "fr-FR";
  }
  if (/\b(guten tag|danke|best[aä]tigen|termin|stornierung|donnerstag|stunden|gro[ßs]e hunde)\b/.test(lower)) {
    return "de-DE";
  }
  if (/\b(ciao|salve|grazie|confermare|appuntamento|cancellazione|gioved[iì]|tutto incluso)\b/.test(lower)) {
    return "it-IT";
  }
  if (/\b(ol[aá]|obrigad[oa]|confirmar|hor[aá]rio|cancelamento|quinta-feira|cachorro)\b/.test(lower)) {
    return "pt-BR";
  }

  const asciiLetters = (trimmed.match(/[A-Za-z]/g) ?? []).length;
  const wordCount = (trimmed.match(/[A-Za-z]{2,}/g) ?? []).length;
  if (
    wordCount >= 2 &&
    asciiLetters / Math.max(1, trimmed.replace(/\s+/g, "").length) > 0.6
  ) {
    return "en-US";
  }

  return null;
}
