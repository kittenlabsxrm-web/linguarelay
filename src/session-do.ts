import { DurableObject } from "cloudflare:workers";
import {
  advanceTurnVersion,
  applyEvidenceToSlot,
  buildDynamicQuickWhispers,
  buildScopedFollowupBrief,
  computeGapSummary,
  consumePendingWhisper,
  createCustomSlot,
  createPresetSlots,
  detectIvrMenuChoice,
  detectSpokenLanguage,
  enqueueWhisper,
  evaluateShortNoticeOutcome,
  extractDeterministicCandidates,
  SUPPORTED_LANGUAGE_CODES,
  TASK_PRESETS,
} from "./checklist";
import {
  extractHybridSlotCandidates,
  LATENCY_FILLER_PHRASES,
  streamAgentReply,
  translateForConsole,
} from "./llm";
import {
  buildLocalizedGreeting,
  buildRepeatRequestPhrase,
  getVoiceForLanguage,
  isOutboundAllowed,
  placeTwilioOutboundCall,
} from "./twilio";
import type {
  CallLeg,
  CallPurpose,
  ChecklistSlot,
  Env,
  TaskCard,
  TaskSnapshot,
  TranscriptEntry,
  TwilioRelayMessage,
  WhisperCommand,
  WhisperPriority,
} from "./types";

export class TaskSessionDO extends DurableObject<Env> {
  private pendingVoicePrompt = "";

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.initSchema();
    });
  }

  private initSchema(): void {
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS task_state (
        id TEXT PRIMARY KEY,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS slots (
        slot_key TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS whispers (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS transcripts (
        id TEXT PRIMARY KEY,
        created_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS call_legs (
        id TEXT PRIMARY KEY,
        claim_id TEXT UNIQUE NOT NULL,
        started_at TEXT NOT NULL,
        data_json TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS meta_counters (
        key TEXT PRIMARY KEY,
        value INTEGER NOT NULL
      );
    `);
  }

  private readTask(): TaskCard | null {
    const row = this.ctx.storage.sql
      .exec<{ data_json: string }>("SELECT data_json FROM task_state LIMIT 1")
      .toArray()[0];
    return row ? (JSON.parse(row.data_json) as TaskCard) : null;
  }

  private writeTask(task: TaskCard): void {
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO task_state (id, data_json) VALUES (?, ?)",
      task.id,
      JSON.stringify(task)
    );
  }

  private readSlots(): ChecklistSlot[] {
    return this.ctx.storage.sql
      .exec<{ data_json: string }>("SELECT data_json FROM slots ORDER BY sort_order ASC")
      .toArray()
      .map((r) => JSON.parse(r.data_json) as ChecklistSlot);
  }

  private writeSlots(slots: ChecklistSlot[]): void {
    this.ctx.storage.sql.exec("DELETE FROM slots");
    slots.forEach((slot, idx) => {
      this.ctx.storage.sql.exec(
        "INSERT INTO slots (slot_key, sort_order, data_json) VALUES (?, ?, ?)",
        slot.key,
        idx,
        JSON.stringify(slot)
      );
    });
  }

  private readWhispers(): WhisperCommand[] {
    return this.ctx.storage.sql
      .exec<{ data_json: string }>("SELECT data_json FROM whispers ORDER BY created_at ASC")
      .toArray()
      .map((r) => JSON.parse(r.data_json) as WhisperCommand);
  }

  private writeWhispers(whispers: WhisperCommand[]): void {
    this.ctx.storage.sql.exec("DELETE FROM whispers");
    for (const w of whispers) {
      this.ctx.storage.sql.exec(
        "INSERT INTO whispers (id, created_at, data_json) VALUES (?, ?, ?)",
        w.id,
        w.createdAt,
        JSON.stringify(w)
      );
    }
  }

  private readTranscripts(): TranscriptEntry[] {
    return this.ctx.storage.sql
      .exec<{ data_json: string }>("SELECT data_json FROM transcripts ORDER BY created_at ASC")
      .toArray()
      .map((r) => JSON.parse(r.data_json) as TranscriptEntry);
  }

  private appendTranscript(entry: TranscriptEntry): void {
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO transcripts (id, created_at, data_json) VALUES (?, ?, ?)",
      entry.id,
      entry.timestamp,
      JSON.stringify(entry)
    );
  }

  private updateTranscriptTranslation(id: string, translatedText: string, translatedLanguage: string): void {
    const row = this.ctx.storage.sql
      .exec<{ data_json: string }>("SELECT data_json FROM transcripts WHERE id = ?", id)
      .toArray()[0];
    if (!row) return;
    const entry = JSON.parse(row.data_json) as TranscriptEntry;
    entry.translatedText = translatedText;
    entry.translatedLanguage = translatedLanguage;
    this.appendTranscript(entry);
    this.broadcastUi({ type: "snapshot", snapshot: this.buildSnapshot() });
  }

  private readCallLegs(): CallLeg[] {
    return this.ctx.storage.sql
      .exec<{ data_json: string }>("SELECT data_json FROM call_legs ORDER BY started_at ASC")
      .toArray()
      .map((r) => JSON.parse(r.data_json) as CallLeg);
  }

  private writeCallLeg(leg: CallLeg): void {
    this.ctx.storage.sql.exec(
      "INSERT OR REPLACE INTO call_legs (id, claim_id, started_at, data_json) VALUES (?, ?, ?, ?)",
      leg.id,
      leg.claimId,
      leg.startedAt,
      JSON.stringify(leg)
    );
  }

  private buildSnapshot(): TaskSnapshot {
    const task = this.readTask();
    if (!task) {
      throw new Error("Task not initialized");
    }
    const slots = this.readSlots();
    const whispers = this.readWhispers();
    const transcripts = this.readTranscripts();
    const callLegs = this.readCallLegs();
    const lastCallee = [...transcripts].reverse().find((t) => t.speaker === "callee");
    return {
      task,
      slots,
      whispers,
      transcripts,
      callLegs,
      gapSummary: computeGapSummary(slots),
      followupBrief: buildScopedFollowupBrief(task, slots),
      quickWhispers: buildDynamicQuickWhispers(task, slots, lastCallee?.originalText ?? ""),
    };
  }

  private broadcastUi(payload: unknown): void {
    const raw = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets("ui")) {
      try {
        ws.send(raw);
      } catch {
        // Ignore stale socket
      }
    }
  }

  private sendToTwilio(payload: Record<string, unknown>): void {
    const raw = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets("twilio")) {
      try {
        ws.send(raw);
      } catch {
        // Ignore stale socket
      }
    }
  }

  async initTask(input: {
    id: string;
    pairingPin: string;
    presetId?: string;
    title?: string;
    businessName?: string;
    targetPhone?: string;
    nativeLanguage?: string;
    targetLanguage?: string;
    requesterName?: string;
    budgetCapUsd?: number | null;
    maxShiftMinutes?: number;
    windowMinutes?: number;
    customSlots?: Array<{ label: string; requirement?: string; kind?: ChecklistSlot["kind"] }>;
  }): Promise<TaskSnapshot> {
    const now = new Date().toISOString();
    const preset = TASK_PRESETS.find((p) => p.id === input.presetId) ?? TASK_PRESETS[0];
    const nativeLanguage = input.nativeLanguage || "zh-CN";
    const requestedTarget = (input.targetLanguage || "auto").trim();
    const autoDetectLanguage =
      requestedTarget === "auto" || !SUPPORTED_LANGUAGE_CODES.has(requestedTarget);
    // Bootstrap auto-detect calls on en-US (native ElevenLabs Flash v2.5 + Deepgram nova-3 multi)
    // so non-English browser users immediately experience cross-language phone calling.
    const bootstrapTarget = autoDetectLanguage ? "en-US" : requestedTarget;

    const task: TaskCard = {
      id: input.id,
      title: input.title?.trim() || preset.title,
      businessName: input.businessName?.trim() || preset.businessName,
      targetPhone: input.targetPhone?.trim() || "+14155550199",
      presetId: preset.id,
      nativeLanguage,
      targetLanguage: bootstrapTarget,
      autoDetectLanguage,
      requesterName: input.requesterName?.trim() || "Alex",
      pairingPin: input.pairingPin,
      budgetCapUsd: input.budgetCapUsd ?? preset.budgetCapUsd,
      turnVersion: 1,
      activeCallLegId: null,
      activeMode: "idle",
      shortNotice: {
        windowMinutes: input.windowMinutes ?? 60,
        maxShiftMinutes: input.maxShiftMinutes ?? 30,
        scheduledAt: null,
        outcome: "not_scheduled",
        summary: null,
        proposedShiftMinutes: null,
      },
      createdAt: now,
      updatedAt: now,
    };

    const slots =
      input.customSlots && input.customSlots.length > 0
        ? input.customSlots.map((s) => createCustomSlot(s, now))
        : createPresetSlots(preset.id, now);

    this.writeTask(task);
    this.writeSlots(slots);
    this.writeWhispers([]);
    this.ctx.storage.sql.exec("DELETE FROM transcripts");
    this.ctx.storage.sql.exec("DELETE FROM call_legs");

    return this.buildSnapshot();
  }

  async getSnapshot(): Promise<TaskSnapshot | null> {
    if (!this.readTask()) return null;
    return this.buildSnapshot();
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    if (url.pathname.startsWith("/ws/twilio/")) {
      this.ctx.acceptWebSocket(server, ["twilio"]);
      return new Response(null, { status: 101, webSocket: client });
    }

    if (url.pathname.startsWith("/ws/ui/")) {
      this.ctx.acceptWebSocket(server, ["ui"]);
      if (this.readTask()) {
        server.send(JSON.stringify({ type: "snapshot", snapshot: this.buildSnapshot() }));
      }
      return new Response(null, { status: 101, webSocket: client });
    }

    return new Response("Not found", { status: 404 });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const text = typeof message === "string" ? message : new TextDecoder().decode(message);
    const tags = this.ctx.getTags(ws);

    if (tags.includes("twilio")) {
      await this.handleTwilioMessage(text);
      return;
    }

    // Physical channel isolation: browser UI messages can ONLY submit private whispers,
    // never write directly to Twilio TTS sockets.
    if (tags.includes("ui")) {
      try {
        const parsed = JSON.parse(text) as {
          type?: string;
          text?: string;
          priority?: WhisperPriority;
        };
        if (parsed.type === "whisper" && parsed.text) {
          await this.submitWhisper(parsed.text, parsed.priority ?? "normal");
        }
      } catch {
        // Ignore malformed UI message
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code, reason);
    } catch {
      // Already closed
    }
  }

  private async handleTwilioMessage(raw: string): Promise<void> {
    let msg: TwilioRelayMessage;
    try {
      msg = JSON.parse(raw) as TwilioRelayMessage;
    } catch {
      return;
    }

    const task = this.readTask();
    if (!task) return;

    console.log(
      "TWILIO_WS_MSG",
      JSON.stringify({
        type: msg.type,
        last: msg.last,
        lang: msg.lang,
        prompt: msg.voicePrompt?.slice(0, 80),
        desc: msg.description,
      })
    );

    if (msg.type === "error") {
      this.appendTranscript({
        id: `tr_${crypto.randomUUID().slice(0, 8)}`,
        callLegId: task.activeCallLegId ?? "call_default",
        speaker: "system",
        originalText: `Twilio WS error: ${msg.description ?? "unknown error"}`,
        originalLanguage: "en-US",
        translatedText: null,
        translatedLanguage: null,
        turnVersion: task.turnVersion,
        timestamp: new Date().toISOString(),
      });
      this.broadcastUi({ type: "snapshot", snapshot: this.buildSnapshot() });
      return;
    }

    if (msg.type === "setup") {
      this.pendingVoicePrompt = "";
      const legId = task.activeCallLegId;
      if (legId) {
        const legs = this.readCallLegs();
        const leg = legs.find((l) => l.id === legId);
        if (leg) {
          leg.status = "in_progress";
          leg.callSid = msg.callSid ?? leg.callSid;
          this.writeCallLeg(leg);
        }
      }
      this.broadcastUi({ type: "snapshot", snapshot: this.buildSnapshot() });
      return;
    }

    if (msg.type === "interrupt") {
      this.pendingVoicePrompt = "";
      task.turnVersion = advanceTurnVersion(task.turnVersion);
      task.updatedAt = new Date().toISOString();
      this.writeTask(task);
      this.appendTranscript({
        id: `tr_${crypto.randomUUID().slice(0, 8)}`,
        callLegId: task.activeCallLegId ?? "call_default",
        speaker: "system",
        originalText: `Caller interrupted agent output (turn invalidated -> v${task.turnVersion}).`,
        originalLanguage: "en-US",
        translatedText: null,
        translatedLanguage: null,
        turnVersion: task.turnVersion,
        timestamp: task.updatedAt,
      });
      this.broadcastUi({ type: "snapshot", snapshot: this.buildSnapshot() });
      return;
    }

    if (msg.type === "prompt" && msg.voicePrompt) {
      const chunk = msg.voicePrompt;
      if (this.pendingVoicePrompt) {
        const needsSpace = /[A-Za-z0-9,.!?]$/.test(this.pendingVoicePrompt.trim());
        this.pendingVoicePrompt = `${this.pendingVoicePrompt.trim()}${needsSpace ? " " : ""}${chunk.trim()}`;
      } else {
        this.pendingVoicePrompt = chunk.trim();
      }
      if (msg.last === false) {
        return;
      }
      const fullPrompt = this.pendingVoicePrompt;
      this.pendingVoicePrompt = "";
      if (fullPrompt) {
        await this.processCalleeUtterance(fullPrompt, "twilio", msg.lang);
      }
      return;
    }

    if (msg.type === "dtmf" && msg.digit) {
      this.appendTranscript({
        id: `tr_${crypto.randomUUID().slice(0, 8)}`,
        callLegId: task.activeCallLegId ?? "call_default",
        speaker: "system",
        originalText: `DTMF digit received: ${msg.digit}`,
        originalLanguage: "en-US",
        translatedText: null,
        translatedLanguage: null,
        turnVersion: task.turnVersion,
        timestamp: new Date().toISOString(),
      });
      this.broadcastUi({ type: "snapshot", snapshot: this.buildSnapshot() });
    }
  }

  async submitWhisper(text: string, priority: WhisperPriority = "normal"): Promise<TaskSnapshot> {
    const task = this.readTask();
    if (!task) throw new Error("Task not initialized");
    const now = new Date().toISOString();

    const updated = enqueueWhisper(this.readWhispers(), {
      id: `wh_${crypto.randomUUID().slice(0, 8)}`,
      text: text.trim() || priority,
      nativeLanguage: task.nativeLanguage,
      priority,
      nowIso: now,
    });
    this.writeWhispers(updated);

    if (priority === "urgent_stop") {
      task.turnVersion = advanceTurnVersion(task.turnVersion);
      task.updatedAt = now;
      this.writeTask(task);
      this.sendToTwilio({ type: "text", token: "", last: true });
      this.appendTranscript({
        id: `tr_${crypto.randomUUID().slice(0, 8)}`,
        callLegId: task.activeCallLegId ?? "call_default",
        speaker: "system",
        originalText: "Immediate control: Stopped current agent turn.",
        originalLanguage: "en-US",
        translatedText: null,
        translatedLanguage: null,
        turnVersion: task.turnVersion,
        timestamp: now,
      });
    } else if (priority === "end_call") {
      task.turnVersion = advanceTurnVersion(task.turnVersion);
      task.activeMode = "idle";
      task.updatedAt = now;
      this.writeTask(task);
      this.sendToTwilio({ type: "end", handoffData: "user_ended" });
      await this.finishActiveCall("completed", "Ended by requester via console");
    }

    const snap = this.buildSnapshot();
    this.broadcastUi({ type: "snapshot", snapshot: snap });
    return snap;
  }

  async startCall(opts: {
    purpose: CallPurpose;
    mode: "simulator" | "twilio";
    toNumber?: string;
    originUrl: string;
    claimId?: string;
  }): Promise<TaskSnapshot> {
    const task = this.readTask();
    if (!task) throw new Error("Task not initialized");
    const now = new Date().toISOString();
    const targetNumber = opts.toNumber?.trim() || task.targetPhone;
    const claimId = opts.claimId || `${opts.purpose}_${Date.now()}`;

    // Idempotency guard: prevent duplicate call legs with identical claimId
    const existingByClaim = this.readCallLegs().find((l) => l.claimId === claimId);
    if (existingByClaim) {
      return this.buildSnapshot();
    }

    const slots = this.readSlots();
    const followupBrief = buildScopedFollowupBrief(task, slots);
    const scopedKeys =
      opts.purpose === "followup"
        ? followupBrief.slotKeys
        : slots.map((s) => s.key);

    const openingLine =
      opts.purpose === "followup"
        ? followupBrief.openingLine && task.targetLanguage === "en-US"
          ? followupBrief.openingLine
          : buildLocalizedGreeting(task.targetLanguage, task.requesterName, task.title, "followup")
        : buildLocalizedGreeting(task.targetLanguage, task.requesterName, task.title, opts.purpose);

    const brief =
      opts.purpose === "followup"
        ? followupBrief.prompt
        : opts.purpose === "short_notice"
          ? `Short-notice confirmation check (authorized max shift: ${task.shortNotice.maxShiftMinutes} min).`
          : `Initial call to confirm all ${slots.length} required items.`;

    const leg: CallLeg = {
      id: `leg_${crypto.randomUUID().slice(0, 8)}`,
      claimId,
      purpose: opts.purpose,
      status: opts.mode === "simulator" ? "simulated" : "pending",
      callSid: null,
      toNumber: targetNumber,
      scopedSlotKeys: scopedKeys,
      brief,
      startedAt: now,
      endedAt: null,
      error: null,
    };

    if (opts.mode === "twilio") {
      const allow = isOutboundAllowed(targetNumber, this.env);
      if (!allow.ok) {
        leg.status = "failed";
        leg.error = allow.reason ?? "Outbound blocked";
        leg.endedAt = now;
        this.writeCallLeg(leg);
        throw new Error(leg.error);
      }
      // Persist leg BEFORE calling Twilio to guarantee idempotency across retries
      this.writeCallLeg(leg);
      task.activeCallLegId = leg.id;
      task.activeMode = "twilio";
      task.targetPhone = targetNumber;
      task.updatedAt = now;
      this.writeTask(task);

      const twimlUrl = `${opts.originUrl}/twilio/voice?taskId=${encodeURIComponent(task.id)}&legId=${encodeURIComponent(leg.id)}`;
      const statusUrl = `${opts.originUrl}/twilio/status?taskId=${encodeURIComponent(task.id)}&legId=${encodeURIComponent(leg.id)}`;

      try {
        const placed = await placeTwilioOutboundCall(this.env, {
          to: targetNumber,
          twimlUrl,
          statusCallbackUrl: statusUrl,
        });
        leg.callSid = placed.callSid;
        leg.status = "queued";
        this.writeCallLeg(leg);
      } catch (err) {
        leg.status = "failed";
        leg.error = err instanceof Error ? err.message : "Twilio call failed";
        leg.endedAt = new Date().toISOString();
        this.writeCallLeg(leg);
        task.activeMode = "idle";
        task.activeCallLegId = null;
        this.writeTask(task);
        throw err;
      }
    } else {
      this.writeCallLeg(leg);
      task.activeCallLegId = leg.id;
      task.activeMode = "simulator";
      task.targetPhone = targetNumber;
      task.updatedAt = now;
      this.writeTask(task);
    }

    const entryId = `tr_${crypto.randomUUID().slice(0, 8)}`;
    this.appendTranscript({
      id: entryId,
      callLegId: leg.id,
      speaker: "agent",
      originalText: openingLine,
      originalLanguage: task.targetLanguage,
      translatedText: null,
      translatedLanguage: null,
      turnVersion: task.turnVersion,
      timestamp: now,
    });

    if (task.targetLanguage !== task.nativeLanguage) {
      this.ctx.waitUntil(
        translateForConsole(this.env, openingLine, task.targetLanguage, task.nativeLanguage).then(
          (translated) => this.updateTranscriptTranslation(entryId, translated, task.nativeLanguage)
        )
      );
    }

    const snap = this.buildSnapshot();
    this.broadcastUi({ type: "snapshot", snapshot: snap });
    return snap;
  }

  async attachInboundPairedCall(welcomeGreeting: string, callSid?: string): Promise<TaskSnapshot> {
    const task = this.readTask();
    if (!task) throw new Error("Task not initialized");
    const now = new Date().toISOString();
    const slots = this.readSlots();
    const leg: CallLeg = {
      id: `paired_${crypto.randomUUID().slice(0, 8)}`,
      claimId: `paired_${callSid ?? Date.now()}`,
      purpose: "initial",
      status: "in_progress",
      callSid: callSid ?? null,
      toNumber: task.targetPhone,
      scopedSlotKeys: slots.map((s) => s.key),
      brief: `Inbound paired call to confirm all ${slots.length} required items.`,
      startedAt: now,
      endedAt: null,
      error: null,
    };
    this.writeCallLeg(leg);
    task.activeCallLegId = leg.id;
    task.activeMode = "twilio";
    task.updatedAt = now;
    this.writeTask(task);

    const entryId = `tr_${crypto.randomUUID().slice(0, 8)}`;
    this.appendTranscript({
      id: entryId,
      callLegId: leg.id,
      speaker: "agent",
      originalText: welcomeGreeting,
      originalLanguage: task.targetLanguage,
      translatedText: null,
      translatedLanguage: null,
      turnVersion: task.turnVersion,
      timestamp: now,
    });

    if (task.targetLanguage !== task.nativeLanguage) {
      this.ctx.waitUntil(
        translateForConsole(this.env, welcomeGreeting, task.targetLanguage, task.nativeLanguage).then(
          (translated) => this.updateTranscriptTranslation(entryId, translated, task.nativeLanguage)
        )
      );
    }

    const snap = this.buildSnapshot();
    this.broadcastUi({ type: "snapshot", snapshot: snap });
    return snap;
  }

  async processCalleeUtterance(
    calleeText: string,
    channel: "simulator" | "twilio" = "simulator",
    reportedLang?: string
  ): Promise<TaskSnapshot> {
    const task = this.readTask();
    if (!task) throw new Error("Task not initialized");
    const now = new Date().toISOString();
    const legId = task.activeCallLegId ?? "leg_default";
    const legs = this.readCallLegs();
    const activeLeg = legs.find((l) => l.id === legId);
    const purpose: CallPurpose = activeLeg?.purpose ?? "initial";
    const turnStarted = task.turnVersion;

    if (task.autoDetectLanguage) {
      const detected = detectSpokenLanguage(calleeText, reportedLang);
      if (detected && detected !== task.targetLanguage) {
        task.targetLanguage = detected;
        task.updatedAt = now;
        this.writeTask(task);
        if (channel === "twilio") {
          this.sendToTwilio({
            type: "language",
            ttsLanguage: detected,
            transcriptionLanguage: detected,
          });
        }
        this.appendTranscript({
          id: `tr_${crypto.randomUUID().slice(0, 8)}`,
          callLegId: legId,
          speaker: "system",
          originalText: `Auto-detected language: ${detected}`,
          originalLanguage: "en-US",
          translatedText: null,
          translatedLanguage: null,
          turnVersion: turnStarted,
          timestamp: now,
        });
      }
    }

    const calleeEntryId = `tr_${crypto.randomUUID().slice(0, 8)}`;
    this.appendTranscript({
      id: calleeEntryId,
      callLegId: legId,
      speaker: "callee",
      originalText: calleeText,
      originalLanguage: task.targetLanguage,
      translatedText: null,
      translatedLanguage: null,
      turnVersion: turnStarted,
      timestamp: now,
    });

    // Auto-detect IVR menu prompts and send real DTMF digits via ConversationRelay
    const ivrChoice = detectIvrMenuChoice(calleeText, task);
    if (ivrChoice) {
      if (channel === "twilio") {
        this.sendToTwilio({ type: "sendDigits", digits: ivrChoice.digit });
      }
      this.appendTranscript({
        id: `tr_${crypto.randomUUID().slice(0, 8)}`,
        callLegId: legId,
        speaker: "system",
        originalText: `IVR Auto-DTMF Sent: "${ivrChoice.digit}" (${ivrChoice.reason})`,
        originalLanguage: "en-US",
        translatedText: null,
        translatedLanguage: null,
        turnVersion: turnStarted,
        timestamp: now,
      });
      // Kick off non-blocking translation so the user still sees what the IVR said
      if (task.targetLanguage !== task.nativeLanguage) {
        this.ctx.waitUntil(
          translateForConsole(this.env, calleeText, task.targetLanguage, task.nativeLanguage).then(
            (translated) => this.updateTranscriptTranslation(calleeEntryId, translated, task.nativeLanguage)
          )
        );
      }
      // Do not talk over an automated phone menu after pressing the key
      const snap = this.buildSnapshot();
      this.broadcastUi({ type: "snapshot", snapshot: snap });
      return snap;
    }

    const prevAssistantText =
      [...this.readTranscripts()].reverse().find((t) => t.speaker === "agent")?.originalText ?? "";

    // Fast-path evidence reconciliation on live Twilio calls:
    // run deterministic extraction synchronously (~0.5ms), start TTS LLM stream immediately,
    // and defer hybrid LLM extraction into waitUntil so callers never sit through serial dead air.
    const currentSlots = this.readSlots();
    const candidates =
      channel === "twilio"
        ? extractDeterministicCandidates(currentSlots, calleeText, legId, now)
        : await extractHybridSlotCandidates(
            this.env,
            currentSlots,
            calleeText,
            legId,
            now,
            prevAssistantText
          );
    const reconciledSlots = currentSlots.map((slot) => {
      const match = candidates.find((c) => c.slotKey === slot.key);
      return match ? applyEvidenceToSlot(slot, match) : slot;
    });
    this.writeSlots(reconciledSlots);

    if (channel === "twilio") {
      const slotsSnapshot = currentSlots;
      this.ctx.waitUntil(
        extractHybridSlotCandidates(
          this.env,
          slotsSnapshot,
          calleeText,
          legId,
          now,
          prevAssistantText
        ).then((hybridCandidates) => {
          if (hybridCandidates.length === 0) return;
          const latestSlots = this.readSlots();
          let changed = false;
          const updatedSlots = latestSlots.map((slot) => {
            const match = hybridCandidates.find((c) => c.slotKey === slot.key);
            if (!match) return slot;
            // Avoid false self-conflicts when LLM rephrases the exact same utterance
            // already recorded deterministically in this turn.
            if (
              slot.evidenceQuote === match.quote &&
              slot.evidenceTimestamp === match.timestamp &&
              slot.evidenceCallLegId === match.callLegId
            ) {
              if (match.hedged && slot.status === "confirmed") {
                changed = true;
                return {
                  ...slot,
                  status: "ambiguous" as const,
                  proposedChange: match.extractedValue,
                  updatedAt: now,
                };
              }
              if (
                !match.hedged &&
                slot.status === "confirmed" &&
                match.extractedValue.length > (slot.confirmedValue?.length ?? 0)
              ) {
                changed = true;
                return {
                  ...slot,
                  confirmedValue: match.extractedValue,
                  updatedAt: now,
                };
              }
              return slot;
            }
            changed = true;
            return applyEvidenceToSlot(slot, match);
          });
          if (changed) {
            this.writeSlots(updatedSlots);
            this.broadcastUi({ type: "snapshot", snapshot: this.buildSnapshot() });
          }
        }).catch(() => {
          // Non-fatal background enrichment error
        })
      );
    }

    if (purpose === "short_notice") {
      task.shortNotice = evaluateShortNoticeOutcome({
        policy: task.shortNotice,
        callStatus: "completed",
        calleeText,
      });
      this.writeTask(task);
    }

    // Consume pending private whisper (if any) without ever leaking raw text to TTS
    const { consumed, whispers } = consumePendingWhisper(this.readWhispers(), now);
    this.writeWhispers(whispers);

    // Kick off non-blocking translation for browser console
    if (task.targetLanguage !== task.nativeLanguage) {
      this.ctx.waitUntil(
        translateForConsole(this.env, calleeText, task.targetLanguage, task.nativeLanguage).then(
          (translated) => this.updateTranscriptTranslation(calleeEntryId, translated, task.nativeLanguage)
        )
      );
    }

    const history = this.readTranscripts()
      .filter((t) => t.speaker === "agent" || t.speaker === "callee")
      .map((t) => ({
        role: (t.speaker === "agent" ? "assistant" : "user") as "assistant" | "user",
        content: t.originalText,
      }));

    // Stream incremental tokens straight to Twilio ConversationRelay with barge-in abort guard
    const streamResult = await streamAgentReply(
      this.env,
      {
        task,
        slots: reconciledSlots,
        calleeText,
        appliedWhisper: consumed,
        purpose,
        history,
      },
      (token) => {
        if (channel === "twilio") {
          const check = this.readTask();
          if (check && check.turnVersion === turnStarted) {
            this.sendToTwilio({ type: "text", token, last: false });
          }
        }
      },
      () => {
        const check = this.readTask();
        return !check || check.turnVersion !== turnStarted;
      }
    );

    // Re-read task to check if caller interrupted during generation (stale turn guard)
    const latestTask = this.readTask();
    if (!latestTask || latestTask.turnVersion !== turnStarted) {
      return this.buildSnapshot();
    }

    const finalReplyText =
      streamResult.text ||
      LATENCY_FILLER_PHRASES[task.targetLanguage] ||
      LATENCY_FILLER_PHRASES["en-US"];

    if (channel === "twilio") {
      if (!streamResult.text) {
        this.sendToTwilio({ type: "text", token: finalReplyText, last: false });
      }
      this.sendToTwilio({ type: "text", token: "", last: true });
    }

    const agentEntryId = `tr_${crypto.randomUUID().slice(0, 8)}`;
    const replyTime = new Date().toISOString();
    this.appendTranscript({
      id: agentEntryId,
      callLegId: legId,
      speaker: "agent",
      originalText: finalReplyText,
      originalLanguage: task.targetLanguage,
      translatedText: null,
      translatedLanguage: null,
      turnVersion: latestTask.turnVersion,
      timestamp: replyTime,
    });

    if (task.targetLanguage !== task.nativeLanguage) {
      this.ctx.waitUntil(
        translateForConsole(
          this.env,
          finalReplyText,
          task.targetLanguage,
          task.nativeLanguage
        ).then((translated) =>
          this.updateTranscriptTranslation(agentEntryId, translated, task.nativeLanguage)
        )
      );
    }

    const snap = this.buildSnapshot();
    this.broadcastUi({ type: "snapshot", snapshot: snap });
    return snap;
  }

  async finishActiveCall(
    status: "completed" | "no_answer" | "busy" | "voicemail" | "failed",
    reason?: string
  ): Promise<TaskSnapshot> {
    const task = this.readTask();
    if (!task) throw new Error("Task not initialized");
    const now = new Date().toISOString();

    if (task.activeCallLegId) {
      const legs = this.readCallLegs();
      const leg = legs.find((l) => l.id === task.activeCallLegId);
      if (leg) {
        leg.status = status;
        leg.endedAt = now;
        if (reason) leg.error = reason;
        this.writeCallLeg(leg);

        if (leg.purpose === "short_notice" && status !== "completed") {
          task.shortNotice = evaluateShortNoticeOutcome({
            policy: task.shortNotice,
            callStatus: status,
          });
        }
      }
    }

    task.activeMode = "idle";
    task.activeCallLegId = null;
    task.updatedAt = now;
    this.writeTask(task);

    const summary = computeGapSummary(this.readSlots());
    this.appendTranscript({
      id: `tr_${crypto.randomUUID().slice(0, 8)}`,
      callLegId: "system",
      speaker: "system",
      originalText:
        status === "completed"
          ? `Call ended (${reason ?? "completed"}). Audit: ${summary.confirmed}/${summary.total} confirmed.`
          : `Call did not reach a live confirmation (${status}). Unresolved items remain open.`,
      originalLanguage: "en-US",
      translatedText: null,
      translatedLanguage: null,
      turnVersion: task.turnVersion,
      timestamp: now,
    });

    const snap = this.buildSnapshot();
    this.broadcastUi({ type: "snapshot", snapshot: snap });
    return snap;
  }

  async switchTargetLanguage(newLanguage: string): Promise<TaskSnapshot> {
    const task = this.readTask();
    if (!task) throw new Error("Task not initialized");
    const now = new Date().toISOString();
    const prev = task.targetLanguage;

    if (newLanguage === "auto") {
      task.autoDetectLanguage = true;
      task.updatedAt = now;
      this.writeTask(task);
      this.appendTranscript({
        id: `tr_${crypto.randomUUID().slice(0, 8)}`,
        callLegId: task.activeCallLegId ?? "system",
        speaker: "system",
        originalText: "Auto language detection re-enabled.",
        originalLanguage: "en-US",
        translatedText: null,
        translatedLanguage: null,
        turnVersion: task.turnVersion,
        timestamp: now,
      });
      const snap = this.buildSnapshot();
      this.broadcastUi({ type: "snapshot", snapshot: snap });
      return snap;
    }

    if (!SUPPORTED_LANGUAGE_CODES.has(newLanguage)) {
      throw new Error(`Unsupported targetLanguage: ${newLanguage}`);
    }
    task.autoDetectLanguage = false;
    task.targetLanguage = newLanguage;
    task.updatedAt = now;
    this.writeTask(task);

    const { voice } = getVoiceForLanguage(newLanguage);
    this.sendToTwilio({
      type: "language",
      ttsLanguage: newLanguage,
      transcriptionLanguage: newLanguage,
    });
    this.sendToTwilio({ type: "config", language: newLanguage, voice });

    this.appendTranscript({
      id: `tr_${crypto.randomUUID().slice(0, 8)}`,
      callLegId: task.activeCallLegId ?? "system",
      speaker: "system",
      originalText: `Mid-call language switched: ${prev} -> ${newLanguage} (voice: ${voice}).`,
      originalLanguage: "en-US",
      translatedText: null,
      translatedLanguage: null,
      turnVersion: task.turnVersion,
      timestamp: now,
    });

    const snap = this.buildSnapshot();
    this.broadcastUi({ type: "snapshot", snapshot: snap });
    return snap;
  }

  async requestRepeat(): Promise<TaskSnapshot> {
    const task = this.readTask();
    if (!task) throw new Error("Task not initialized");
    const phrase = buildRepeatRequestPhrase(task.targetLanguage);
    const now = new Date().toISOString();
    task.turnVersion = advanceTurnVersion(task.turnVersion);
    task.updatedAt = now;
    this.writeTask(task);

    this.sendToTwilio({ type: "text", token: phrase, last: true });
    const entryId = `tr_${crypto.randomUUID().slice(0, 8)}`;
    this.appendTranscript({
      id: entryId,
      callLegId: task.activeCallLegId ?? "call_default",
      speaker: "agent",
      originalText: phrase,
      originalLanguage: task.targetLanguage,
      translatedText: null,
      translatedLanguage: null,
      turnVersion: task.turnVersion,
      timestamp: now,
    });
    if (task.targetLanguage !== task.nativeLanguage) {
      this.ctx.waitUntil(
        translateForConsole(this.env, phrase, task.targetLanguage, task.nativeLanguage).then(
          (translated) => this.updateTranscriptTranslation(entryId, translated, task.nativeLanguage)
        )
      );
    }
    const snap = this.buildSnapshot();
    this.broadcastUi({ type: "snapshot", snapshot: snap });
    return snap;
  }

  async scheduleShortNoticeCheck(opts: {
    delaySeconds: number;
    maxShiftMinutes: number;
    mode: "simulator" | "twilio";
    originUrl: string;
  }): Promise<TaskSnapshot> {
    const task = this.readTask();
    if (!task) throw new Error("Task not initialized");
    const runAt = Date.now() + Math.max(2, opts.delaySeconds) * 1000;
    task.shortNotice = {
      ...task.shortNotice,
      maxShiftMinutes: opts.maxShiftMinutes,
      scheduledAt: new Date(runAt).toISOString(),
      outcome: "scheduled",
      summary: `Short-notice confirmation scheduled in ${Math.max(2, opts.delaySeconds)}s (auto-approve shift <= ${opts.maxShiftMinutes} min).`,
    };
    task.updatedAt = new Date().toISOString();
    this.writeTask(task);

    await this.ctx.storage.put("pending_short_notice", {
      claimId: `sn_${runAt}`,
      mode: opts.mode,
      originUrl: opts.originUrl,
    });
    await this.ctx.storage.setAlarm(runAt);

    const snap = this.buildSnapshot();
    this.broadcastUi({ type: "snapshot", snapshot: snap });
    return snap;
  }

  async alarm(): Promise<void> {
    const pending = await this.ctx.storage.get<{
      claimId: string;
      mode: "simulator" | "twilio";
      originUrl: string;
    }>("pending_short_notice");
    if (!pending) return;
    await this.ctx.storage.delete("pending_short_notice");

    try {
      await this.startCall({
        purpose: "short_notice",
        mode: pending.mode,
        originUrl: pending.originUrl,
        claimId: pending.claimId,
      });
    } catch (err) {
      await this.finishActiveCall(
        "failed",
        err instanceof Error ? err.message : "Short-notice call failed"
      );
    }
  }

  async handleTwilioStatusCallback(
    legId: string,
    callStatus: string,
    errorDetail?: string
  ): Promise<void> {
    const task = this.readTask();
    if (task && errorDetail) {
      this.appendTranscript({
        id: `tr_${crypto.randomUUID().slice(0, 8)}`,
        callLegId: legId || "system",
        speaker: "system",
        originalText: `Twilio error: ${errorDetail}`,
        originalLanguage: "en-US",
        translatedText: null,
        translatedLanguage: null,
        turnVersion: task.turnVersion,
        timestamp: new Date().toISOString(),
      });
    }
    const normalized = callStatus.toLowerCase();
    if (normalized === "completed") {
      await this.finishActiveCall("completed", errorDetail ?? "Completed via Twilio");
    } else if (normalized === "no-answer") {
      await this.finishActiveCall("no_answer", errorDetail ?? "No answer");
    } else if (normalized === "busy") {
      await this.finishActiveCall("busy", errorDetail ?? "Line busy");
    } else if (normalized === "failed" || normalized === "canceled") {
      await this.finishActiveCall("failed", errorDetail ?? `Twilio status: ${normalized}`);
    } else {
      const legs = this.readCallLegs();
      const leg = legs.find((l) => l.id === legId);
      if (leg) {
        leg.status = normalized === "ringing" ? "ringing" : "in_progress";
        if (errorDetail) leg.error = errorDetail;
        this.writeCallLeg(leg);
      }
      if (task || leg) {
        this.broadcastUi({ type: "snapshot", snapshot: this.buildSnapshot() });
      }
    }
  }

  async recordCallRecording(input: {
    legId?: string;
    callSid?: string;
    recordingSid: string;
    recordingUrl: string;
    durationSec?: number | null;
  }): Promise<TaskSnapshot> {
    const task = this.readTask();
    if (!task) throw new Error("Task not initialized");
    const legs = this.readCallLegs();
    const targetLeg =
      (input.legId && input.legId !== "paired"
        ? legs.find((l) => l.id === input.legId)
        : undefined) ??
      (input.callSid ? legs.find((l) => l.callSid === input.callSid) : undefined) ??
      legs[legs.length - 1];

    if (targetLeg) {
      targetLeg.recordingSid = input.recordingSid;
      targetLeg.recordingUrl = input.recordingUrl;
      targetLeg.recordingDurationSec = input.durationSec ?? null;
      this.writeCallLeg(targetLeg);
    }

    const durationStr =
      typeof input.durationSec === "number" && Number.isFinite(input.durationSec)
        ? `, ${input.durationSec}s`
        : "";
    this.appendTranscript({
      id: `tr_${crypto.randomUUID().slice(0, 8)}`,
      callLegId: targetLeg?.id ?? "system",
      speaker: "system",
      originalText: `Dual-channel recording ready (${input.recordingSid}${durationStr}). Play in Twilio Console -> Monitor -> Logs -> Recordings.`,
      originalLanguage: "en-US",
      translatedText: null,
      translatedLanguage: null,
      turnVersion: task.turnVersion,
      timestamp: new Date().toISOString(),
    });

    const snap = this.buildSnapshot();
    this.broadcastUi({ type: "snapshot", snapshot: snap });
    return snap;
  }
}
