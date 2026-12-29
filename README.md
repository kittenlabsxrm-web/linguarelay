# LinguaRelay

Cross-language and accessible AI phone accountability proxy built with **Twilio ConversationRelay** and **Cloudflare Workers + Durable Objects (SQLite)**.

## Live Demo

- **Web Console**: https://linguarelay.kittenlabs-hq.workers.dev
- **Judge Dial-In Number**: `+1 (830) 445-7314` (create a task card in the browser, then dial in and enter the 4-digit pairing PIN)

## Why LinguaRelay

Most voice AI demos translate sentences live and hope the call went well. In real life, a bad phone call fails silently: the provider says "probably Thursday" or "base price is $60", and a generic summary marks the booking as confirmed.

LinguaRelay turns every phone call into a **verifiable commitment ledger**:

1. **2-Step Scenario UI with Zero Language Setup**: Pick a scenario card (dog grooming, auto checkup, or dinner booking) and start immediately. Browser language sets the UI automatically, with **12 native console languages** (Chinese, Japanese, Korean, Spanish, French, German, Italian, Portuguese, Hindi, Vietnamese, English) for live transcript translation and private whispers.
2. **Verified Voice Pipeline (12-Language Console -> Fluent English / Nova-3 Voice)**: Phone voice defaults to fluent **English** via Twilio's built-in **ElevenLabs Flash v2.5** (`21m00Tcm4TlvDq8ikWAM-flash_v2_5`) and Deepgram `nova-3-general` (`multi` code-switching), with 7 verified Nova-3 call-voice locales (`en-US`, `es-US`, `fr-FR`, `de-DE`, `it-IT`, `pt-BR`, `hi-IN`). Your console stays in your native language while the AI speaks naturally to the business.
3. **Sub-300ms Streaming & Fast Turn-Taking**: Powered by `qwen/qwen3.8-27b` SSE token streaming (**177-226ms** live turn latency measured across real PSTN calls), `turnDetection="false"` with `speechTimeout="700"`, partial-prompt buffering (`last: false` / `last: true`), SSE tail flushing, and turn-versioned barge-in guards.
4. **Private Native-Language Whisper Queue**: Type instructions in your native language (e.g., Chinese, Japanese, Spanish) or tap dynamic context-aware chips. Whispers live in a physically isolated command queue (`waiting_turn -> applied | superseded`), so raw text never leaks directly to outbound TTS.
5. **Context-Aware Hybrid Evidence Audit Table**: Synchronous deterministic extraction (~0.5ms) keeps phone latency low, while hybrid LLM extraction runs asynchronously in `ctx.waitUntil(...)` with previous-question context (`prevAssistantText`) so short replies like `"Yes."` confirm the right slot immediately. Boolean polarity normalization and generic-to-specific same-day time refinement prevent false conflicts (`"Thursday Afternoon Slot"` -> `"Thursday at 3:00 PM"`), while hedged answers stay `ambiguous` and real contradictions become `conflict`.
6. **Natural Off-Topic & Busy-Callback Handling**: Handles small talk, math, unknown private facts (zero hallucination on missing details like vaccine records), wrong numbers, and busy/call-back-later requests without robotic repetition.
7. **IVR Auto-DTMF, Scoped Follow-up & Opt-In Dual-Channel Recording**: Automatically presses DTMF digits via `sendDigits` on automated phone menus, launches 1-click follow-ups scoped strictly to unresolved items, schedules Durable Object Alarms for short-notice checks, supports opt-in dual-channel recording (`ENABLE_CALL_RECORDING="true"`, off by default to avoid PSTN STT prompt suppression), and exports `.txt` receipts or `.ics` calendar invites.
8. **Accessibility Text-to-Call**: Works as a live text-to-voice phone relay for deaf, hard-of-hearing, speech-impaired, or call-anxious users.

## Architecture

```
Browser Console (2-Step Scenario UI + Bilingual zh/en + Exports)
       |  WebSocket (/ws/ui/:taskId) + REST (/api/tasks/*)
       v
Cloudflare Worker (src/index.ts)
  - /twilio/inbound (<Gather> 4-digit PIN) -> /twilio/pair
  - /twilio/voice, /twilio/status (error diagnostics), /twilio/recording
       |
       v
TaskSessionDO (SQLite Durable Object + Alarms + Hibernation)
  - Auto Language Detection + Isolated Whisper Queue
  - SSE Token Streaming (qwen/qwen3.8-27b) + Prompt Chunk Buffering
  - Sync Deterministic + Async waitUntil Hybrid Evidence Engine (Context-Aware + Polarity & Time Refinement)
  - IVR Auto-DTMF sendDigits + Idempotent Call Leg Claiming
       |  WebSocket (/ws/twilio/:taskId)
       v
Twilio ConversationRelay (ElevenLabs Flash v2.5 EN + Deepgram nova-3-general) <-> PSTN Call
```

## Quick Start (Local Simulator, Zero Cost)

Requires Node.js 20+.

```bash
npm install
npm run typecheck
npm test
npm run dev
```

Open `http://127.0.0.1:8787`, pick a scenario card, click **Get Pairing PIN & Start**, and expand **No phone handy? Open Web Simulator** to test IVR Auto-DTMF, cross-language console translation, ambiguous base-price quotes, private native-language whispers, scoped follow-ups, short-notice DO Alarms, and `.txt`/`.ics` exports.

## Live Twilio Deployment

1. Copy `.dev.vars.example` to `.dev.vars` (local) or set secrets with `npx wrangler secret put <NAME>`.
2. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, and `ALLOWED_OUTBOUND_NUMBERS` (or set `OPEN_DEMO_MODE=true` for US/CA-only public demos capped at 180 seconds per call).
3. Set `LLM_API_URL`, `LLM_API_KEY` (supports comma-separated failover keys), and `LLM_MODEL` (default `qwen/qwen3.8-27b` on Groq or any OpenAI-compatible endpoint).
4. Run `npm run deploy`.

## Security & Compliance

- Brief AI identity, recording, and transcription disclosure at the start of every call.
- `X-Twilio-Signature` HMAC-SHA1 verification on webhooks when `ENFORCE_TWILIO_SIGNATURE=true`.
- Explicit E.164 `ALLOWED_OUTBOUND_NUMBERS` allowlist (or `OPEN_DEMO_MODE` US/CA + 180s `TimeLimit`) and optional `DEMO_ACCESS_TOKEN`.
- Zero SMS/A2P 10DLC dependency: voice-only workflow.

## License

MIT
