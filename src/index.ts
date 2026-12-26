import { generatePairingPin, LANGUAGE_OPTIONS, TASK_PRESETS } from "./checklist";
import { TaskSessionDO } from "./session-do";
import {
  buildConversationRelayTwiml,
  buildDynamicHints,
  buildInboundPinGatherTwiml,
  buildLocalizedGreeting,
  NOVA3_LANGUAGES,
  verifyTwilioSignature,
} from "./twilio";
import type { ChecklistSlot, Env, WhisperPriority } from "./types";

export { TaskSessionDO };

interface TaskSessionRpc {
  initTask(input: {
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
  }): Promise<unknown>;
  getSnapshot(): Promise<unknown | null>;
  submitWhisper(text: string, priority?: WhisperPriority): Promise<unknown>;
  startCall(opts: {
    purpose: "initial" | "followup" | "short_notice";
    mode: "simulator" | "twilio";
    toNumber?: string;
    originUrl: string;
    claimId?: string;
  }): Promise<unknown>;
  processCalleeUtterance(text: string, channel?: "simulator" | "twilio"): Promise<unknown>;
  finishActiveCall(
    status: "completed" | "no_answer" | "busy" | "voicemail" | "failed",
    reason?: string
  ): Promise<unknown>;
  scheduleShortNoticeCheck(opts: {
    delaySeconds: number;
    maxShiftMinutes: number;
    mode: "simulator" | "twilio";
    originUrl: string;
  }): Promise<unknown>;
  handleTwilioStatusCallback(legId: string, callStatus: string, errorDetail?: string): Promise<void>;
  recordCallRecording(input: {
    legId?: string;
    callSid?: string;
    recordingSid: string;
    recordingUrl: string;
    durationSec?: number | null;
  }): Promise<unknown>;
  attachInboundPairedCall(welcomeGreeting: string, callSid?: string): Promise<unknown>;
  switchTargetLanguage(newLanguage: string): Promise<unknown>;
  requestRepeat(): Promise<unknown>;
}

function getTaskStub(env: Env, taskId: string): TaskSessionRpc {
  const id = env.TASK_SESSION.idFromName(taskId);
  return env.TASK_SESSION.get(id) as unknown as TaskSessionRpc;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function checkDemoAuth(request: Request, env: Env): boolean {
  if (!env.DEMO_ACCESS_TOKEN) return true;
  const authHeader = request.headers.get("X-Demo-Token");
  return authHeader === env.DEMO_ACCESS_TOKEN;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // WebSocket routes (Twilio ConversationRelay + Browser Console)
    if (path.startsWith("/ws/twilio/") || path.startsWith("/ws/ui/")) {
      const taskId = decodeURIComponent(path.split("/")[3] ?? "");
      if (!taskId) return new Response("Missing taskId", { status: 400 });
      const stub = env.TASK_SESSION.get(env.TASK_SESSION.idFromName(taskId));
      return stub.fetch(request);
    }

    // Twilio inbound judge pairing: dial Twilio number and enter 4-digit PIN from console
    if (path === "/twilio/inbound" && request.method === "POST") {
      const form = await request.formData();
      const params: Record<string, string> = {};
      for (const [k, v] of form.entries()) params[k] = String(v);
      if (env.ENFORCE_TWILIO_SIGNATURE === "true" && env.TWILIO_AUTH_TOKEN) {
        const ok = await verifyTwilioSignature(
          env.TWILIO_AUTH_TOKEN,
          request.headers.get("X-Twilio-Signature"),
          request.url,
          params
        );
        if (!ok) return new Response("Invalid signature", { status: 403 });
      }
      const twiml = buildInboundPinGatherTwiml(`${url.origin}/twilio/pair`);
      return new Response(twiml, { headers: { "Content-Type": "text/xml; charset=utf-8" } });
    }

    if (path === "/twilio/pair" && request.method === "POST") {
      const form = await request.formData();
      const params: Record<string, string> = {};
      for (const [k, v] of form.entries()) params[k] = String(v);
      if (env.ENFORCE_TWILIO_SIGNATURE === "true" && env.TWILIO_AUTH_TOKEN) {
        const ok = await verifyTwilioSignature(
          env.TWILIO_AUTH_TOKEN,
          request.headers.get("X-Twilio-Signature"),
          request.url,
          params
        );
        if (!ok) return new Response("Invalid signature", { status: 403 });
      }
      const digits = (params.Digits ?? "").replace(/\D/g, "");
      const taskId = `pin-${digits}`;
      const stub = getTaskStub(env, taskId);
      const snap = (await stub.getSnapshot()) as {
        task: {
          targetLanguage: string;
          autoDetectLanguage?: boolean;
          requesterName: string;
          title: string;
          businessName: string;
          budgetCapUsd: number | null;
        };
        slots: Array<{ label: string }>;
      } | null;
      if (!snap) {
        return new Response(
          `<?xml version="1.0" encoding="UTF-8"?><Response><Say voice="Polly.Joanna">Sorry, pairing code ${digits.split("").join(" ")} was not found. Please check your browser console and call again.</Say></Response>`,
          { headers: { "Content-Type": "text/xml; charset=utf-8" } }
        );
      }
      const wsScheme = url.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${wsScheme}//${url.host}/ws/twilio/${encodeURIComponent(taskId)}`;
      const actionUrl = `${url.origin}/twilio/status?taskId=${encodeURIComponent(taskId)}&legId=paired`;
      const welcomeGreeting = buildLocalizedGreeting(
        snap.task.targetLanguage,
        snap.task.requesterName,
        snap.task.title,
        "paired"
      );
      const pairedSnap = (await stub.attachInboundPairedCall(welcomeGreeting, params.CallSid)) as {
        task?: { activeCallLegId?: string | null };
      };
      const pairedLegId = pairedSnap?.task?.activeCallLegId || "paired";
      const recordingStatusCallbackUrl =
        env.ENABLE_CALL_RECORDING === "true"
          ? `${url.origin}/twilio/recording?taskId=${encodeURIComponent(taskId)}&legId=${encodeURIComponent(pairedLegId)}`
          : undefined;
      const twiml = buildConversationRelayTwiml({
        wsUrl,
        actionUrl,
        language: snap.task.targetLanguage,
        welcomeGreeting,
        recordingStatusCallbackUrl,
        codeSwitchMulti: Boolean(
          snap.task.autoDetectLanguage && NOVA3_LANGUAGES.has(snap.task.targetLanguage)
        ),
        hints: buildDynamicHints({
          language: snap.task.targetLanguage,
          businessName: snap.task.businessName,
          requesterName: snap.task.requesterName,
          title: snap.task.title,
          budgetCapUsd: snap.task.budgetCapUsd,
          slotLabels: snap.slots.map((s) => s.label),
        }),
        customParameters: { taskId, paired: "true" },
      });
      return new Response(twiml, { headers: { "Content-Type": "text/xml; charset=utf-8" } });
    }

    // Twilio Voice webhook (returns ConversationRelay TwiML)
    if (path === "/twilio/voice" && request.method === "POST") {
      const taskId = url.searchParams.get("taskId") ?? "";
      const legId = url.searchParams.get("legId") ?? "";
      if (!taskId) return new Response("Missing taskId", { status: 400 });

      const form = await request.formData();
      const params: Record<string, string> = {};
      for (const [k, v] of form.entries()) {
        params[k] = String(v);
      }

      if (env.ENFORCE_TWILIO_SIGNATURE === "true" && env.TWILIO_AUTH_TOKEN) {
        const ok = await verifyTwilioSignature(
          env.TWILIO_AUTH_TOKEN,
          request.headers.get("X-Twilio-Signature"),
          request.url,
          params
        );
        if (!ok) return new Response("Invalid signature", { status: 403 });
      }

      const stub = getTaskStub(env, taskId);
      const snap = (await stub.getSnapshot()) as {
        task: {
          targetLanguage: string;
          autoDetectLanguage?: boolean;
          requesterName: string;
          title: string;
          businessName: string;
          budgetCapUsd: number | null;
        };
        slots: Array<{ label: string }>;
      } | null;
      const lang = snap?.task.targetLanguage ?? "en-US";
      const requester = snap?.task.requesterName ?? "our user";
      const title = snap?.task.title ?? "appointment confirmation";

      const wsScheme = url.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${wsScheme}//${url.host}/ws/twilio/${encodeURIComponent(taskId)}`;
      const actionUrl = `${url.origin}/twilio/status?taskId=${encodeURIComponent(taskId)}&legId=${encodeURIComponent(legId)}`;

      const recordingStatusCallbackUrl =
        env.ENABLE_CALL_RECORDING === "true"
          ? `${url.origin}/twilio/recording?taskId=${encodeURIComponent(taskId)}&legId=${encodeURIComponent(legId)}`
          : undefined;
      const twiml = buildConversationRelayTwiml({
        wsUrl,
        actionUrl,
        language: lang,
        welcomeGreeting: buildLocalizedGreeting(lang, requester, title, "initial"),
        recordingStatusCallbackUrl,
        codeSwitchMulti: Boolean(snap?.task.autoDetectLanguage && NOVA3_LANGUAGES.has(lang)),
        hints: buildDynamicHints({
          language: lang,
          businessName: snap?.task.businessName,
          requesterName: requester,
          title,
          budgetCapUsd: snap?.task.budgetCapUsd,
          slotLabels: snap?.slots.map((s) => s.label),
        }),
        customParameters: { taskId, legId },
      });

      return new Response(twiml, {
        headers: { "Content-Type": "text/xml; charset=utf-8" },
      });
    }

    // Twilio status callback
    if (path === "/twilio/status" && request.method === "POST") {
      const taskId = url.searchParams.get("taskId") ?? "";
      const legId = url.searchParams.get("legId") ?? "";
      const form = await request.formData();
      const params: Record<string, string> = {};
      for (const [k, v] of form.entries()) {
        params[k] = String(v);
      }

      if (env.ENFORCE_TWILIO_SIGNATURE === "true" && env.TWILIO_AUTH_TOKEN) {
        const ok = await verifyTwilioSignature(
          env.TWILIO_AUTH_TOKEN,
          request.headers.get("X-Twilio-Signature"),
          request.url,
          params
        );
        if (!ok) return new Response("Invalid signature", { status: 403 });
      }

      console.log(
        "TWILIO_STATUS",
        JSON.stringify({
          taskId,
          legId,
          callStatus: params.CallStatus,
          sessionStatus: params.SessionStatus,
          errorCode: params.ErrorCode,
          errorMessage: params.ErrorMessage,
        })
      );

      if (taskId && legId) {
        const status = params.CallStatus || "completed";
        const errorDetail =
          params.ErrorCode || params.ErrorMessage
            ? `Twilio ${params.ErrorCode ?? ""} ${params.ErrorMessage ?? ""}`.trim()
            : undefined;
        await getTaskStub(env, taskId).handleTwilioStatusCallback(legId, status, errorDetail);
      }
      return new Response("OK", { status: 200 });
    }

    // Twilio dual-channel recording completion callback
    if (path === "/twilio/recording" && request.method === "POST") {
      const taskId = url.searchParams.get("taskId") ?? "";
      const legId = url.searchParams.get("legId") ?? "";
      const form = await request.formData();
      const params: Record<string, string> = {};
      for (const [k, v] of form.entries()) {
        params[k] = String(v);
      }

      if (env.ENFORCE_TWILIO_SIGNATURE === "true" && env.TWILIO_AUTH_TOKEN) {
        const ok = await verifyTwilioSignature(
          env.TWILIO_AUTH_TOKEN,
          request.headers.get("X-Twilio-Signature"),
          request.url,
          params
        );
        if (!ok) return new Response("Invalid signature", { status: 403 });
      }

      const recordingSid = params.RecordingSid ?? "";
      const recordingUrl = params.RecordingUrl ?? "";
      const parsedDuration = params.RecordingDuration
        ? Number.parseInt(params.RecordingDuration, 10)
        : NaN;
      if (taskId && recordingSid) {
        await getTaskStub(env, taskId).recordCallRecording({
          legId: legId || undefined,
          callSid: params.CallSid || undefined,
          recordingSid,
          recordingUrl,
          durationSec: Number.isFinite(parsedDuration) ? parsedDuration : null,
        });
      }
      return new Response("OK", { status: 200 });
    }

    // Metadata for UI dropdowns
    if (path === "/api/meta" && request.method === "GET") {
      return json({
        presets: TASK_PRESETS,
        languages: LANGUAGE_OPTIONS,
        twilioConfigured: Boolean(
          env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_PHONE_NUMBER
        ),
        llmConfigured: Boolean(env.LLM_API_URL && env.LLM_API_KEY),
        twilioNumber: env.TWILIO_PHONE_NUMBER ?? null,
      });
    }

    // Create task card (keyed by 4-digit PIN for zero-extra-binding inbound pairing)
    if (path === "/api/tasks" && request.method === "POST") {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        const pairingPin = generatePairingPin();
        const id = `pin-${pairingPin}`;
        const stub = getTaskStub(env, id);
        const snapshot = await stub.initTask({
          id,
          pairingPin,
          presetId: typeof body.presetId === "string" ? body.presetId : undefined,
          title: typeof body.title === "string" ? body.title : undefined,
          businessName: typeof body.businessName === "string" ? body.businessName : undefined,
          targetPhone: typeof body.targetPhone === "string" ? body.targetPhone : undefined,
          nativeLanguage: typeof body.nativeLanguage === "string" ? body.nativeLanguage : undefined,
          targetLanguage: typeof body.targetLanguage === "string" ? body.targetLanguage : undefined,
          requesterName: typeof body.requesterName === "string" ? body.requesterName : undefined,
          budgetCapUsd: typeof body.budgetCapUsd === "number" ? body.budgetCapUsd : null,
          maxShiftMinutes:
            typeof body.maxShiftMinutes === "number" ? body.maxShiftMinutes : 30,
          windowMinutes: typeof body.windowMinutes === "number" ? body.windowMinutes : 60,
          customSlots: Array.isArray(body.customSlots)
            ? (body.customSlots as Array<{
                label: string;
                requirement?: string;
                kind?: ChecklistSlot["kind"];
              }>)
            : undefined,
        });
        return json(snapshot, 201);
      } catch (err) {
        return json({ error: err instanceof Error ? err.message : "Failed to create task" }, 400);
      }
    }

    // Task-scoped routes: /api/tasks/:taskId/:action
    const match = path.match(/^\/api\/tasks\/([^/]+)(?:\/([^/]+))?$/);
    if (match) {
      const taskId = decodeURIComponent(match[1]);
      const action = match[2];
      const stub = getTaskStub(env, taskId);

      try {
        if (!action && request.method === "GET") {
          const snapshot = await stub.getSnapshot();
          if (!snapshot) return json({ error: "Task not found" }, 404);
          return json(snapshot);
        }

        if (action === "call" && request.method === "POST") {
          const body = (await request.json()) as {
            mode?: "simulator" | "twilio";
            toNumber?: string;
          };
          const mode = body.mode ?? "simulator";
          if (mode === "twilio" && !checkDemoAuth(request, env)) {
            return json({ error: "Valid X-Demo-Token required for real Twilio calls" }, 401);
          }
          const snapshot = await stub.startCall({
            purpose: "initial",
            mode,
            toNumber: body.toNumber,
            originUrl: url.origin,
          });
          return json(snapshot);
        }

        if (action === "followup" && request.method === "POST") {
          const body = (await request.json()) as {
            mode?: "simulator" | "twilio";
            toNumber?: string;
          };
          const mode = body.mode ?? "simulator";
          if (mode === "twilio" && !checkDemoAuth(request, env)) {
            return json({ error: "Valid X-Demo-Token required for real Twilio calls" }, 401);
          }
          const snapshot = await stub.startCall({
            purpose: "followup",
            mode,
            toNumber: body.toNumber,
            originUrl: url.origin,
          });
          return json(snapshot);
        }

        if (action === "short-notice" && request.method === "POST") {
          const body = (await request.json()) as {
            mode?: "simulator" | "twilio";
            delaySeconds?: number;
            maxShiftMinutes?: number;
            immediate?: boolean;
          };
          const mode = body.mode ?? "simulator";
          if (mode === "twilio" && !checkDemoAuth(request, env)) {
            return json({ error: "Valid X-Demo-Token required for real Twilio calls" }, 401);
          }
          if (body.immediate) {
            const snapshot = await stub.startCall({
              purpose: "short_notice",
              mode,
              originUrl: url.origin,
            });
            return json(snapshot);
          }
          const snapshot = await stub.scheduleShortNoticeCheck({
            delaySeconds: body.delaySeconds ?? 5,
            maxShiftMinutes: body.maxShiftMinutes ?? 30,
            mode,
            originUrl: url.origin,
          });
          return json(snapshot);
        }

        if (action === "whisper" && request.method === "POST") {
          const body = (await request.json()) as {
            text?: string;
            priority?: WhisperPriority;
          };
          if (!body.text && (!body.priority || body.priority === "normal")) {
            return json({ error: "Whisper text is required" }, 400);
          }
          const snapshot = await stub.submitWhisper(body.text ?? "", body.priority ?? "normal");
          return json(snapshot);
        }

        if (action === "simulate-utterance" && request.method === "POST") {
          const body = (await request.json()) as { text?: string };
          if (!body.text?.trim()) {
            return json({ error: "Utterance text is required" }, 400);
          }
          const snapshot = await stub.processCalleeUtterance(body.text.trim(), "simulator");
          return json(snapshot);
        }

        if (action === "repeat" && request.method === "POST") {
          return json(await stub.requestRepeat());
        }

        if (action === "language" && request.method === "POST") {
          const body = (await request.json()) as { targetLanguage?: string };
          if (!body.targetLanguage) return json({ error: "targetLanguage required" }, 400);
          return json(await stub.switchTargetLanguage(body.targetLanguage));
        }

        if (action === "simulate-hangup" && request.method === "POST") {
          const body = (await request.json()) as {
            status?: "completed" | "no_answer" | "busy" | "voicemail" | "failed";
            reason?: string;
          };
          const snapshot = await stub.finishActiveCall(
            body.status ?? "completed",
            body.reason ?? "Callee ended call early"
          );
          return json(snapshot);
        }
      } catch (err) {
        return json({ error: err instanceof Error ? err.message : "Operation failed" }, 400);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
