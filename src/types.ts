export type SlotStatus = "unasked" | "confirmed" | "ambiguous" | "conflict";

export type WhisperStatus =
  | "queued"
  | "waiting_turn"
  | "applied"
  | "superseded"
  | "rejected";

export type WhisperPriority = "normal" | "urgent_stop" | "end_call";

export type CallPurpose = "initial" | "followup" | "short_notice";

export type CallLegStatus =
  | "pending"
  | "queued"
  | "ringing"
  | "in_progress"
  | "completed"
  | "no_answer"
  | "busy"
  | "voicemail"
  | "failed"
  | "simulated";

export type ShortNoticeOutcome =
  | "not_scheduled"
  | "scheduled"
  | "reconfirmed"
  | "change_proposed"
  | "unverified";

export interface ChecklistSlot {
  id: string;
  key: string;
  label: string;
  requirement: string;
  kind: "time" | "price" | "boolean" | "policy" | "custom";
  status: SlotStatus;
  confirmedValue: string | null;
  evidenceQuote: string | null;
  evidenceSpeaker: "callee" | null;
  evidenceTimestamp: string | null;
  evidenceCallLegId: string | null;
  proposedChange: string | null;
  conflictHistory: Array<{
    previousValue: string;
    previousQuote: string;
    newValue: string;
    newQuote: string;
    timestamp: string;
  }>;
  updatedAt: string;
}

export interface WhisperCommand {
  id: string;
  text: string;
  nativeLanguage: string;
  priority: WhisperPriority;
  status: WhisperStatus;
  note: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface TranscriptEntry {
  id: string;
  callLegId: string;
  speaker: "agent" | "callee" | "system";
  originalText: string;
  originalLanguage: string;
  translatedText: string | null;
  translatedLanguage: string | null;
  turnVersion: number;
  timestamp: string;
}

export interface CallLeg {
  id: string;
  claimId: string;
  purpose: CallPurpose;
  status: CallLegStatus;
  callSid: string | null;
  toNumber: string;
  scopedSlotKeys: string[];
  brief: string;
  startedAt: string;
  endedAt: string | null;
  error: string | null;
  recordingSid?: string | null;
  recordingUrl?: string | null;
  recordingDurationSec?: number | null;
}

export interface ShortNoticePolicy {
  windowMinutes: number;
  maxShiftMinutes: number;
  scheduledAt: string | null;
  outcome: ShortNoticeOutcome;
  summary: string | null;
  proposedShiftMinutes: number | null;
}

export interface TaskCard {
  id: string;
  title: string;
  businessName: string;
  targetPhone: string;
  presetId: string;
  nativeLanguage: string;
  targetLanguage: string;
  autoDetectLanguage?: boolean;
  requesterName: string;
  pairingPin: string;
  budgetCapUsd: number | null;
  turnVersion: number;
  activeCallLegId: string | null;
  activeMode: "idle" | "simulator" | "twilio";
  shortNotice: ShortNoticePolicy;
  createdAt: string;
  updatedAt: string;
}

export interface TaskSnapshot {
  task: TaskCard;
  slots: ChecklistSlot[];
  whispers: WhisperCommand[];
  transcripts: TranscriptEntry[];
  callLegs: CallLeg[];
  gapSummary: {
    confirmed: number;
    ambiguous: number;
    conflict: number;
    unasked: number;
    total: number;
    readyForCompletion: boolean;
  };
  followupBrief: {
    canFollowup: boolean;
    slotKeys: string[];
    prompt: string;
    openingLine: string;
  };
  quickWhispers: Array<{ label: string; text: string }>;
}

export interface Env {
  ASSETS: Fetcher;
  TASK_SESSION: DurableObjectNamespace;
  TWILIO_ACCOUNT_SID?: string;
  TWILIO_AUTH_TOKEN?: string;
  TWILIO_PHONE_NUMBER?: string;
  DEMO_ACCESS_TOKEN?: string;
  ALLOWED_OUTBOUND_NUMBERS?: string;
  OPEN_DEMO_MODE?: string;
  MAX_DAILY_CALLS?: string;
  LLM_API_URL?: string;
  LLM_API_KEY?: string;
  LLM_MODEL?: string;
  ENFORCE_TWILIO_SIGNATURE?: string;
  ENABLE_CALL_RECORDING?: string;
}

export interface TwilioRelayMessage {
  type: "setup" | "prompt" | "interrupt" | "dtmf" | "error";
  sessionId?: string;
  accountSid?: string;
  callSid?: string;
  from?: string;
  to?: string;
  voicePrompt?: string;
  lang?: string;
  last?: boolean;
  utteranceUntilInterrupt?: string;
  digit?: string;
  description?: string;
  customParameters?: Record<string, string>;
}
