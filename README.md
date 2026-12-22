# LinguaRelay

Cross-language and accessible AI phone accountability proxy built with **Twilio ConversationRelay** and **Cloudflare Workers + Durable Objects (SQLite)**.

## Why LinguaRelay

Most voice AI demos translate sentences live and hope the call went well. In real life, a bad phone call fails silently: the provider says "probably Thursday" or "base price is $60", and a generic summary marks the booking as confirmed.

LinguaRelay turns every phone call into a **verifiable commitment ledger**:

1. **Pre-Call Mandatory Checklist**: Define required slots (exact time, large-dog acceptance, all-in price cap, cancellation policy) before dialing.
2. **Private Native-Language Whisper Queue & Dynamic Chips**: Type instructions in your native language (or click context-aware chips that adapt to shift proposals, base-price quotes, and remaining gaps). Whispers live in a physically isolated command queue (`waiting_turn -> applied | superseded`), so your raw text can never leak directly into outbound TTS.
3. **Low-Latency SSE Streaming & IVR Auto-DTMF**: Streams LLM tokens directly to Twilio ConversationRelay with barge-in turn invalidation (`turnVersion`), and automatically navigates standard phone menus via `sendDigits` when it hears prompts like "Press 2 for appointments".
4. **Hybrid Evidence-Backed Audit Table**: Combines fast LLM structured JSON extraction with deterministic callee-only, anti-hedge, and conflict rules. Hedged wording (`maybe`, `probably`, `base price`, `around`) is forced to `ambiguous`; contradictions are flagged `conflict` instead of silently overwritten; cancellation fees never collide with total price.
5. **1-Click Scoped Follow-up & Short-Notice Re-Confirmation**: Launches a targeted callback covering ONLY unresolved slots without altering confirmed details, plus a Durable Object Alarm before the appointment. Shifts beyond your authorized limit wait for human approval; unanswered calls ALWAYS show `unverified`.
6. **Judge-Friendly Inbound PIN Pairing & Exports**: Every task generates a 4-digit pairing PIN (`POST /twilio/inbound` -> `<Gather>` -> `/twilio/pair`) so judges anywhere can dial in and roleplay the business without needing a US/CA outbound test number. Export committed details as a bilingual receipt (`.txt`) or calendar invite (`.ics`).
7. **Accessibility Text-to-Call**: Pick `en-US` for both languages and LinguaRelay becomes a live text-to-voice phone assistant for deaf, hard-of-hearing, speech-impaired, or call-anxious users.

## Architecture

```
Browser Console (Bilingual UI + Dynamic Whisper Chips + Exports)
       |  WebSocket (/ws/ui/:taskId) + REST (/api/tasks/*)
       v
Cloudflare Worker (src/index.ts)
  - /twilio/inbound (<Gather> 4-digit PIN) -> /twilio/pair
  - /twilio/voice & /twilio/status (HMAC-SHA1 verified)
       |
       v
TaskSessionDO (SQLite Durable Object + Alarms + Hibernation)
  - Isolated Whisper Queue (never piped directly to TTS)
  - SSE Token Streaming + Turn-Versioned Barge-in Guard
  - Hybrid Evidence Engine + IVR Auto-DTMF sendDigits
  - Idempotent Call Leg Claiming (prevents duplicate callbacks)
       |  WebSocket (/ws/twilio/:taskId)
       v
Twilio ConversationRelay <-> PSTN Phone Call
```

## Quick Start (Local Simulator, Zero Cost)

Requires Node.js 20+.

```bash
npm install
npm run typecheck
npm test
npm run dev
```

Open `http://127.0.0.1:8787`, create a task card, and keep mode set to **Live Simulator** to test:
- IVR Menu Auto-DTMF (`IVR Menu (Auto-DTMF)`)
- Callee curveballs (`Base price only`, `Busy / hang up early`, `Propose +90 min shift`, `No answer`)
- Dynamic native-language whisper chips & live translation
- Gap Audit -> 1-Click Scoped Follow-up -> `.txt` / `.ics` exports
- Short-Notice confirmation via Durable Object Alarm

## Live Twilio Deployment

1. Copy `.dev.vars.example` to `.dev.vars` (local) or set secrets with `npx wrangler secret put <NAME>`.
2. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, and `ALLOWED_OUTBOUND_NUMBERS` (or set `OPEN_DEMO_MODE=true` for US/CA-only public demos capped at 180 seconds per call).
3. Optionally set `LLM_API_URL`, `LLM_API_KEY` (supports comma-separated failover keys), and `LLM_MODEL` (any OpenAI-compatible endpoint such as Groq or OpenAI).
4. Run `npm run deploy`.

## Security & Compliance

- Brief AI identity and transcription disclosure at the start of every call.
- `X-Twilio-Signature` HMAC-SHA1 verification on webhooks when `ENFORCE_TWILIO_SIGNATURE=true`.
- Explicit E.164 `ALLOWED_OUTBOUND_NUMBERS` allowlist (or `OPEN_DEMO_MODE` US/CA + 180s `TimeLimit`) and optional `DEMO_ACCESS_TOKEN`.
- Zero SMS/A2P 10DLC dependency: voice-only workflow.

## License

MIT
