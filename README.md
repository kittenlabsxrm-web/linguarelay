# LinguaRelay

Cross-language and accessible AI phone accountability proxy built with **Twilio ConversationRelay** and **Cloudflare Workers + Durable Objects (SQLite)**.

## Why LinguaRelay

Most voice AI demos translate sentences live and hope the call went well. In real life, a bad phone call fails silently: the provider says "probably Thursday" or "base price is $60", and a generic summary marks the booking as confirmed.

LinguaRelay turns every phone call into a **verifiable commitment ledger**:

1. **Pre-Call Mandatory Checklist**: Define required slots (exact time, large-dog acceptance, all-in price cap, cancellation policy) before dialing.
2. **Private Native-Language Whisper Queue**: Type instructions in your native language while the AI negotiates in the target language. Whispers live in a physically isolated command queue (`waiting_turn -> applied | superseded`), so your raw text can never leak directly into outbound TTS.
3. **Accessibility Text-to-Call**: Pick `en-US` for both languages and LinguaRelay becomes a live text-to-voice phone assistant for deaf, hard-of-hearing, speech-impaired, or call-anxious users.
4. **Evidence-Backed Audit Table**: Only explicit `callee` statements can mark a slot `confirmed`, always tied to an exact quote and timestamp. Hedged language (`maybe`, `probably`, `base price`, `around`) is forced to `ambiguous`. Contradictions are flagged `conflict` instead of silently overwritten.
5. **1-Click Scoped Follow-up**: Generates a targeted callback brief covering ONLY unresolved slots without altering already-confirmed details.
6. **Short-Notice Re-Confirmation**: Schedules a Durable Object Alarm before the appointment. Shifts beyond your authorized limit wait for human approval; unanswered calls ALWAYS show `unverified` (never "booking stands").

## Architecture

```
Browser Console (Bilingual UI + Private Whisper Queue)
       |  WebSocket (/ws/ui/:taskId) + REST (/api/tasks/*)
       v
Cloudflare Worker (src/index.ts)
       |
       v
TaskSessionDO (SQLite Durable Object + Alarms + Hibernation)
  - Isolated Whisper Queue (never piped directly to TTS)
  - Turn-versioned Barge-in Guard (interrupt invalidates stale turns)
  - Evidence-Backed Checklist Engine (src/checklist.ts)
  - Idempotent Call Leg Claiming (prevents duplicate callbacks)
       |  WebSocket (/ws/twilio/:taskId) + TwiML (/twilio/voice)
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
- Callee curveballs (`Base price only`, `Busy / hang up early`, `Propose +90 min shift`, `No answer`)
- Native-language whisper injection with status transitions
- Gap Audit -> 1-Click Scoped Follow-up
- Short-Notice confirmation via Durable Object Alarm

## Live Twilio Deployment

1. Copy `.dev.vars.example` to `.dev.vars` (local) or set secrets with `npx wrangler secret put <NAME>`.
2. Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER`, and `ALLOWED_OUTBOUND_NUMBERS`.
3. Optionally set `LLM_API_URL`, `LLM_API_KEY`, and `LLM_MODEL` (any OpenAI-compatible endpoint such as Groq or OpenAI).
4. Run `npm run deploy`.

## Security & Compliance

- Brief AI identity and transcription disclosure at the start of every call.
- `X-Twilio-Signature` HMAC-SHA1 verification on webhooks when `ENFORCE_TWILIO_SIGNATURE=true`.
- Explicit E.164 `ALLOWED_OUTBOUND_NUMBERS` allowlist and optional `DEMO_ACCESS_TOKEN`.
- Zero SMS/A2P 10DLC dependency: voice-only workflow.

## License

MIT
