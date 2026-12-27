import assert from "node:assert/strict";
import { test } from "node:test";
import {
  advanceTurnVersion,
  applyEvidenceToSlot,
  buildDynamicQuickWhispers,
  buildScopedFollowupBrief,
  computeGapSummary,
  consumePendingWhisper,
  createPresetSlots,
  detectIvrMenuChoice,
  detectSpokenLanguage,
  enqueueWhisper,
  evaluateShortNoticeOutcome,
  isTurnCurrent,
  reconcileSlotsFromUtterance,
} from "../src/checklist.js";
import { stripThinkTags } from "../src/llm.js";
import type { TaskCard } from "../src/types.js";

const NOW = "2026-12-20T23:00:00.000Z";

function makeTask(): TaskCard {
  return {
    id: "task_1",
    title: "Dog Bath & Grooming Appointment",
    businessName: "Paws & Suds Grooming",
    targetPhone: "+14155550199",
    presetId: "pet-grooming",
    nativeLanguage: "zh-CN",
    targetLanguage: "en-US",
    requesterName: "Alex",
    pairingPin: "4821",
    budgetCapUsd: 80,
    turnVersion: 1,
    activeCallLegId: "leg_1",
    activeMode: "simulator",
    shortNotice: {
      windowMinutes: 60,
      maxShiftMinutes: 30,
      scheduledAt: null,
      outcome: "not_scheduled",
      summary: null,
      proposedShiftMinutes: null,
    },
    createdAt: NOW,
    updatedAt: NOW,
  };
}

test("user whisper input never marks a checklist slot confirmed", () => {
  const [slot] = createPresetSlots("pet-grooming", NOW);
  const updated = applyEvidenceToSlot(slot, {
    slotKey: slot.key,
    speaker: "user_whisper",
    quote: "Thursday at 3:00 PM is confirmed",
    extractedValue: "Thursday 3:00 PM",
    explicitlyConfirmed: true,
    timestamp: NOW,
    callLegId: "leg_1",
  });
  assert.equal(updated.status, "unasked");
  assert.equal(updated.confirmedValue, null);
});

test("hedged callee wording forces ambiguous status instead of confirmed", () => {
  const slots = createPresetSlots("pet-grooming", NOW);
  const after = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Our base price is $60, though the large dog surcharge depends on coat.",
    "leg_1",
    NOW
  );
  const priceSlot = after.find((s) => s.key === "total_price");
  assert.ok(priceSlot);
  assert.equal(priceSlot.status, "ambiguous");
  assert.equal(priceSlot.confirmedValue, null);
  assert.match(priceSlot.proposedChange ?? "", /Base \$60/);
});

test("contradicting a previously confirmed value flags conflict without overwriting", () => {
  const slots = createPresetSlots("pet-grooming", NOW);
  const first = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Confirmed total is $75 all-in including the large dog surcharge.",
    "leg_1",
    NOW
  );
  const priceFirst = first.find((s) => s.key === "total_price");
  assert.equal(priceFirst?.status, "confirmed");
  assert.equal(priceFirst?.confirmedValue, "$75 total");

  const second = reconcileSlotsFromUtterance(
    first,
    "callee",
    "Total is $95 all-in for large dogs.",
    "leg_2",
    "2026-12-20T23:10:00.000Z"
  );
  const priceSecond = second.find((s) => s.key === "total_price");
  assert.equal(priceSecond?.status, "conflict");
  assert.equal(priceSecond?.confirmedValue, "$75 total");
  assert.equal(priceSecond?.proposedChange, "$95 total");
  assert.equal(priceSecond?.conflictHistory.length, 1);
});

test("scoped follow-up brief covers only unresolved slots and locks confirmed ones", () => {
  const task = makeTask();
  let slots = createPresetSlots("pet-grooming", NOW);
  slots = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Sure, we can confirm Thursday at 3:00 PM.",
    "leg_1",
    NOW
  );
  slots = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Our base price is $60 plus a surcharge depending on size.",
    "leg_1",
    NOW
  );

  const brief = buildScopedFollowupBrief(task, slots);
  assert.equal(brief.canFollowup, true);
  assert.deepEqual(brief.slotKeys, ["large_dog_accepted", "total_price", "cancellation_policy"]);
  assert.match(brief.prompt, /DO NOT modify already confirmed items/i);
  assert.match(brief.openingLine, /AI assistant/i);

  const summary = computeGapSummary(slots);
  assert.equal(summary.confirmed, 1);
  assert.equal(summary.ambiguous, 1);
  assert.equal(summary.unasked, 2);
  assert.equal(summary.readyForCompletion, false);
});

test("whisper queue supersedes stale pending instructions and separates urgent stop", () => {
  let queue = enqueueWhisper([], {
    id: "w1",
    text: "问下周四 2 点",
    nativeLanguage: "zh-CN",
    priority: "normal",
    nowIso: NOW,
  });
  queue = enqueueWhisper(queue, {
    id: "w2",
    text: "改问周五 3 点",
    nativeLanguage: "zh-CN",
    priority: "normal",
    nowIso: NOW,
  });
  assert.equal(queue[0].status, "superseded");
  assert.equal(queue[1].status, "waiting_turn");

  const { consumed, whispers } = consumePendingWhisper(queue, NOW);
  assert.equal(consumed?.id, "w2");
  assert.equal(whispers[1].status, "applied");
});

test("short-notice confirmation treats no-answer as unverified and excessive shift as change_proposed", () => {
  const policy = makeTask().shortNotice;

  const noAnswer = evaluateShortNoticeOutcome({
    policy,
    callStatus: "no_answer",
  });
  assert.equal(noAnswer.outcome, "unverified");
  assert.match(noAnswer.summary ?? "", /Do not assume/i);

  const smallShift = evaluateShortNoticeOutcome({
    policy,
    callStatus: "completed",
    calleeText: "We need to push it by 20 minutes.",
  });
  assert.equal(smallShift.outcome, "reconfirmed");

  const bigShift = evaluateShortNoticeOutcome({
    policy,
    callStatus: "completed",
    calleeText: "Actually we need to push the slot 90 minutes later.",
  });
  assert.equal(bigShift.outcome, "change_proposed");
  assert.equal(bigShift.proposedShiftMinutes, 90);
});

test("turn version guard invalidates stale LLM responses on barge-in interrupt", () => {
  const startedTurn = 3;
  const activeTurn = advanceTurnVersion(startedTurn);
  assert.equal(isTurnCurrent(activeTurn, startedTurn), false);
  assert.equal(isTurnCurrent(activeTurn, activeTurn), true);
});

test("cancellation fee does not overwrite confirmed total price and base price does not pollute large-dog acceptance", () => {
  let slots = createPresetSlots("pet-grooming", NOW);
  slots = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Sure, we can confirm Thursday at 3:00 PM for your dog.",
    "leg_1",
    NOW
  );
  slots = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Our base price is $60, though the large dog surcharge depends on coat.",
    "leg_1",
    NOW
  );
  assert.equal(slots.find((s) => s.key === "large_dog_accepted")?.status, "unasked");
  assert.equal(slots.find((s) => s.key === "total_price")?.status, "ambiguous");

  slots = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Yes, we accept large dogs including 65 lb Golden Retrievers.",
    "leg_2",
    NOW
  );
  slots = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Confirmed total is $75 all-in including the large dog surcharge.",
    "leg_2",
    NOW
  );
  slots = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Free cancellation with 24 hours notice, otherwise a $20 fee.",
    "leg_2",
    NOW
  );

  const summary = computeGapSummary(slots);
  assert.equal(summary.confirmed, 4);
  assert.equal(summary.conflict, 0);
  assert.equal(slots.find((s) => s.key === "total_price")?.confirmedValue, "$75 total");
  assert.equal(slots.find((s) => s.key === "cancellation_policy")?.status, "confirmed");
});

test("IVR menu detector picks appointments digit for booking calls", () => {
  const res = detectIvrMenuChoice(
    "Welcome to Paws and Suds. Press 1 for billing, press 2 for appointments, or press 0 for operator."
  );
  assert.ok(res);
  assert.equal(res.digit, "2");
});

test("dynamic quick whispers adapt to shift proposals in user native language", () => {
  const task = makeTask();
  const slots = createPresetSlots("pet-grooming", NOW);
  const chips = buildDynamicQuickWhispers(
    task,
    slots,
    "Actually we need to push the slot 90 minutes later today."
  );
  assert.equal(chips.length, 3);
  assert.match(chips[0].label, /90/);
});

test("stripThinkTags removes hidden reasoning blocks and em-dashes", () => {
  assert.equal(
    stripThinkTags("<think>internal plan</think>Sure, Thursday works\u20143 PM."),
    "Sure, Thursday works-3 PM."
  );
});

test("multilingual hedge patterns catch Japanese, Spanish, and Korean uncertainty", () => {
  const slots = createPresetSlots("pet-grooming", NOW);
  const jaHedged = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "基本料金は60ドルですが、大型犬の追加料金は毛質によります。",
    "leg_ja",
    NOW
  );
  assert.equal(jaHedged.find((s) => s.key === "total_price")?.status, "ambiguous");
  assert.equal(jaHedged.find((s) => s.key === "large_dog_accepted")?.status, "unasked");
  // Direct applyEvidenceToSlot check for hedged JA/ES/KO wording
  const base = slots[2];
  assert.equal(
    applyEvidenceToSlot(base, {
      slotKey: base.key,
      speaker: "callee",
      quote: "基本料金は60ドルですが、大型犬の追加料金は毛質によります。",
      extractedValue: "Base $60",
      timestamp: NOW,
      callLegId: "leg_ja",
    }).status,
    "ambiguous"
  );
  assert.equal(
    applyEvidenceToSlot(base, {
      slotKey: base.key,
      speaker: "callee",
      quote: "El precio base es $60 pero depende del perro.",
      extractedValue: "Base $60",
      timestamp: NOW,
      callLegId: "leg_es",
    }).status,
    "ambiguous"
  );
  assert.equal(
    applyEvidenceToSlot(base, {
      slotKey: base.key,
      speaker: "callee",
      quote: "기본 요금은 60달러이고 추가 요금이 달라질 수 있습니다.",
      extractedValue: "Base $60",
      timestamp: NOW,
      callLegId: "leg_ko",
    }).status,
    "ambiguous"
  );
  assert.equal(
    applyEvidenceToSlot(base, {
      slotKey: base.key,
      speaker: "callee",
      quote: "Le prix de base est 60€, mais ça dépend du chien.",
      extractedValue: "Base 60€",
      timestamp: NOW,
      callLegId: "leg_fr",
    }).status,
    "ambiguous"
  );
  assert.equal(
    applyEvidenceToSlot(base, {
      slotKey: base.key,
      speaker: "callee",
      quote: "基礎價是60美元，大型犬另外算。",
      extractedValue: "Base $60",
      timestamp: NOW,
      callLegId: "leg_zhtw",
    }).status,
    "ambiguous"
  );
  const viConfirmed = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "Xác nhận thứ năm lúc 3 giờ chiều, chấp nhận chó lớn, tổng cộng 75 đô bao gồm phụ phí, hủy miễn phí trước 24 giờ.",
    "leg_vi",
    NOW
  );
  assert.equal(computeGapSummary(viConfirmed).confirmed, 4);
});

test("detectSpokenLanguage identifies major scripts and ignores short ambiguous noise", () => {
  assert.equal(detectSpokenLanguage("你好，周四下午可以"), "zh-CN");
  assert.equal(detectSpokenLanguage("Sure, we can confirm Thursday at 2 PM"), "en-US");
  assert.equal(detectSpokenLanguage("木曜日の午後3時で確定です"), "ja-JP");
  assert.equal(detectSpokenLanguage("목요일 오후 3시 가능합니다"), "ko-KR");
  assert.equal(detectSpokenLanguage("Hola, confirmamos el jueves a las 3 PM"), "es-US");
  assert.equal(detectSpokenLanguage("Xác nhận thứ năm lúc 3 giờ"), "vi-VN");
  assert.equal(detectSpokenLanguage("OK"), null);
  assert.equal(detectSpokenLanguage("anything", "ja"), "ja-JP");
});

test("casual spoken Chinese confirmation confirms all 4 slots cleanly", () => {
  let slots = createPresetSlots("pet-grooming", NOW);
  slots = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "行吧，那就周四下午两点，65磅金毛我们也接，全包75美元。",
    "leg_zh_casual",
    NOW
  );
  slots = reconcileSlotsFromUtterance(
    slots,
    "callee",
    "提前24小时取消不要钱，临时取消收20。",
    "leg_zh_casual",
    NOW
  );
  const summary = computeGapSummary(slots);
  assert.equal(summary.confirmed, 4);
  assert.equal(summary.ambiguous, 0);
  assert.equal(summary.conflict, 0);
});

test("boolean slot polarity avoids false conflicts on equivalent confirmations and catches reversals", () => {
  const slots = createPresetSlots("pet-grooming", NOW);
  const largeDog = slots.find((s) => s.key === "large_dog_accepted")!;
  const confirmed = applyEvidenceToSlot(largeDog, {
    slotKey: largeDog.key,
    speaker: "callee",
    quote: "Yes.",
    extractedValue: "Yes",
    hedged: false,
    explicitlyConfirmed: true,
    timestamp: NOW,
    callLegId: "leg_1",
  });
  assert.equal(confirmed.status, "confirmed");

  const reworded = applyEvidenceToSlot(confirmed, {
    slotKey: largeDog.key,
    speaker: "callee",
    quote: "We can do Thursday at 3:00 PM, $75 all-in total including the large dog surcharge.",
    extractedValue: "Accepted (large dog ok)",
    hedged: false,
    explicitlyConfirmed: true,
    timestamp: NOW,
    callLegId: "leg_1",
  });
  assert.equal(reworded.status, "confirmed");

  const reversed = applyEvidenceToSlot(reworded, {
    slotKey: largeDog.key,
    speaker: "callee",
    quote: "Actually, no, we cannot accept large dogs.",
    extractedValue: "No, we cannot accept large dogs",
    hedged: false,
    explicitlyConfirmed: true,
    timestamp: NOW,
    callLegId: "leg_1",
  });
  assert.equal(reversed.status, "conflict");
});

test("time slot allows generic-to-specific same-day refinement and flags real clock conflicts", () => {
  const slots = createPresetSlots("pet-grooming", NOW);
  const appt = slots.find((s) => s.key === "appointment_time")!;
  const vague = applyEvidenceToSlot(appt, {
    slotKey: appt.key,
    speaker: "callee",
    quote: "Yes.",
    extractedValue: "Thursday Afternoon Slot",
    hedged: false,
    explicitlyConfirmed: true,
    timestamp: NOW,
    callLegId: "leg_1",
  });
  assert.equal(vague.status, "confirmed");

  const refined = applyEvidenceToSlot(vague, {
    slotKey: appt.key,
    speaker: "callee",
    quote: "We can do Thursday at 3:00 PM.",
    extractedValue: "Thursday at 3:00 PM",
    hedged: false,
    explicitlyConfirmed: true,
    timestamp: NOW,
    callLegId: "leg_1",
  });
  assert.equal(refined.status, "confirmed");
  assert.equal(refined.confirmedValue, "Thursday at 3:00 PM");

  const conflicting = applyEvidenceToSlot(refined, {
    slotKey: appt.key,
    speaker: "callee",
    quote: "Actually Thursday at 5:00 PM.",
    extractedValue: "Thursday at 5:00 PM",
    hedged: false,
    explicitlyConfirmed: true,
    timestamp: NOW,
    callLegId: "leg_1",
  });
  assert.equal(conflicting.status, "conflict");
});
