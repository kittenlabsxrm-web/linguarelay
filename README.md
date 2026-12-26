# LinguaRelay

Cross-language and accessible AI phone accountability proxy built with **Twilio ConversationRelay** and **Cloudflare Workers + Durable Objects (SQLite)**.

## Live Demo

- **Web Console**: https://linguarelay.kittenlabs-hq.workers.dev
- **Judge Dial-In Number**: `+1 (830) 445-7314` (create a task card in the browser, then dial in and enter the 4-digit pairing PIN)

## Why LinguaRelay

Most voice AI demos translate sentences live and hope the call went well. In real life, a bad phone call fails silently: the provider says "probably Thursday" or "base price is $60", and a generic summary marks the booking as confirmed.

LinguaRelay turns every phone call into a **verifiable commitment ledger**:

1. **2-Step Scenario UI with Zero Language Setup**: Pick a scenario card (dog grooming, auto checkup, or dinner booking) and start immediately. Browser language sets the UI automatically, and call language defaults to `auto` detection across 12 supported locales.
2. **Automatic Mid-Call Language Detection**: Combines Twilio's reported `lang` field with deterministic script and lexical detection (`detectSpokenLanguage`) to switch voice and STT dynamically mid-call via ConversationRelay `{ type: "language" }` messages. Chinese-bootstrapped calls stay on proven-working Deepgram `nova-2-general` without English `hints` poisoning, while English-bootstrapped calls use Deepgram `nova-3-general` with `multi`.
3. **Human-Speed Voices & Streaming**: Powered by Google **Chirp3-HD** voices (`cmn-CN-Chirp3-HD-Aoede`, `en-US-Chirp3-HD-Aoede`, etc.; `cmn-TW-Wavenet-A` for `zh-TW`), `qwen/qwen3.8-27b` SSE token streaming (~180-493ms TTFT on Groq), partial-prompt buffering (`last: false` / `last: true`), and turn-versioned barge-in guards.
4. **Private Native-Language Whisper Queue**: Type instructions in your native language (or tap dynamic context-aware chips). Whispers live in a physically isolated command queue (`waiting_turn -> applied | superseded`), so raw text never leaks directly to outbound TTS.
5. **Non-Blocking Hybrid Evidence Audit Table**: Synchronous deterministic extraction (~0.5ms) keeps phone latency low, while hybrid LLM extraction runs asynchronously in `ctx.waitUntil(...)` with same-utterance deduplication to prevent false self-conflicts. Hedged answers stay `ambiguous`; contradictions become `conflict`; cancellation fees never overwrite total price.
6. **Natural Off-Topic & Busy-Callback Handling**: Handles small talk, math, unknown private facts (zero hallucination on missing details like vaccine records), wrong numbers, and busy/call-back-later requests without robotic repetition.
7. **IVR Auto-DTMF, Scoped Follow-up & Dual-Channel Recording**: Automatically presses DTMF digits via `sendDigits` on automated phone menus, launches 1-click follow-ups scoped strictly to unresolved items, schedules Durable Object Alarms for short-notice checks, records dual-channel audio (`<Start><Recording channels="dual">`), and exports `.txt` receipts or `.ics` calendar invites.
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
  - Sync Deterministic + Async waitUntil Hybrid Evidence Engine
  - IVR Auto-DTMF sendDigits + Idempotent Call Leg Claiming
       |  WebSocket (/ws/twilio/:taskId)
       v
Twilio ConversationRelay (Dual Recording + Google Chirp3-HD) <-> PSTN Call
```

## Quick Start (Local Simulator, Zero Cost)

Requires Node.js 20+.

```bash
npm install
npm run typecheck
npm test
npm run dev
```

Open `http://127.0.0.1:8787`, pick a scenario card, click **Get Pairing PIN & Start**, and expand **No phone handy? Open Web Simulator** to test IVR Auto-DTMF, multilingual auto-detection, ambiguous base-price quotes, private whispers, scoped follow-ups, short-notice DO Alarms, and `.txt`/`.ics` exports.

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
