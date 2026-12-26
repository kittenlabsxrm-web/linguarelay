# LinguaRelay - Devpost Submission Draft (Track 1)

> All copy below is ready to paste into the Twilio Voice AI Hackathon submission form on Devpost (deadline: 2027-01-25 17:00 PST; live service required through 2027-02-16).

## Project Name
LinguaRelay

## Elevator Pitch (Tagline)
Cross-language and accessible AI phone proxy that turns spoken calls into evidence-backed commitment checklists with auto language detection and isolated native-language whispers.

## Track
Track 1 (Real-World Utility / Practical Voice AI Agent)

## Live Links
- **Live Demo URL**: https://linguarelay.kittenlabs-hq.workers.dev
- **Live Judge Phone Number**: `+1 (830) 445-7314` (enter the 4-digit pairing PIN from the web console)

## Built With
`twilio`, `twilio-conversationrelay`, `cloudflare-workers`, `durable-objects`, `sqlite`, `deepgram`, `google-chirp3-hd`, `groq`, `qwen`, `typescript`, `websockets`

## Inspiration
Non-native speakers, deaf and hard-of-hearing users, and people with phone anxiety often dread routine calls to groomers, clinics, mechanics, or restaurants. Existing voice AI translators simply stream words and write optimistic summaries, which fail silently when a receptionist says "probably Thursday" or "base price starts at $60 before surcharges." We wanted a phone proxy you can actually hold accountable.

## What It Does
- **2-Step Scenario Flow**: Pick a scenario card (dog grooming, auto checkup, or dinner booking) and start in one click with zero manual language setup.
- **Automatic Language Detection**: Detects the caller's language on the fly across 12 supported locales and sends ConversationRelay `{ type: "language" }` updates mid-call so speech recognition and Google Chirp3-HD voices switch seamlessly.
- **Private Native-Language Whisper Queue**: Type instructions in your own language during a live call. Whispers sit in a physically isolated queue (`waiting_turn -> applied | superseded`) so raw user text never leaks verbatim into outbound TTS.
- **Evidence-Backed Audit Table**: Forces hedged answers ("maybe", "around", "base price") to `ambiguous`, flags contradictions as `conflict` instead of overwriting earlier commitments, and keeps cancellation fees separate from total price.
- **IVR Auto-DTMF & Gap Recovery**: Automatically sends `sendDigits` on automated menus, launches 1-click follow-ups scoped strictly to unresolved items, schedules Durable Object Alarms for short-notice re-confirmation, records dual-channel audio (`<Start><Recording channels="dual">`), and exports `.txt` receipts and `.ics` calendar invites.

## How We Built It
- **Twilio ConversationRelay + Dual Recording**: Streams live STT/TTS over WebSockets while `<Start><Recording channels="dual">` separates caller and AI audio tracks for quality auditing and callback verification via `/twilio/recording`.
- **Cloudflare Workers + SQLite Durable Objects (`TaskSessionDO`)**: Persists task state, checklist evidence, isolated whispers, transcripts, call legs, and idempotent alarm scheduling with WebSocket Hibernation.
- **Sub-300ms Voice Pipeline**: Pairs `qwen/qwen3.8-27b` SSE streaming (with full tail flushing and turn-versioned barge-in cancellation) with synchronous deterministic slot extraction (~0.5ms) and non-blocking `ctx.waitUntil()` hybrid LLM extraction that deduplicates same-utterance updates to prevent false self-conflicts.

## Challenges We Ran Into
1. **Hidden Reasoning Latency**: Early tests with a reasoning model (`openai/gpt-oss-120b`) plus serial LLM extraction created 3 to 6 seconds of dead air per turn. Moving extraction off the critical path and switching to `qwen/qwen3.8-27b` cut Chinese first-token latency to 180-493ms.
2. **Partial Prompt Chunking & Cut-Off Replies**: Aggressive silence timeouts and unbuffered `last: false` chunks triggered premature turns, while an unflushed SSE decoder dropped trailing Chinese tokens. Adding `last`-flag buffering, `turnMinSilence="550"`, and tail flushing fixed both.
3. **English Hints Poisoning Mandarin STT**: Passing English preset terms like `Dog Bath` in `hints` caused Deepgram `nova-2-general` to mishear Mandarin "不方便" as `"Bath"`. Omitting `hints` on non-English calls eliminated the poisoning while keeping TwiML validation clean.
4. **Robotic Off-Topic Pivots & Hallucinations**: Dedicated off-topic, small-talk, busy-callback, and zero-private-fact-hallucination prompting (plus injecting the previous assistant reply) stopped the agent from repeating the same booking question or inventing vaccine records.

## Accomplishments That We're Proud Of
- Zero-cost `$0.00` out-of-pocket build using Twilio Hackathon promo credits and Cloudflare edge SQLite Durable Objects.
- End-to-end judge accessibility: dial `+1 (830) 445-7314` with any 4-digit PIN from the browser, no outbound allowlist required.
- Clean 2-step consumer interface with auto language detection and 21/21 passing unit tests plus live WSS E2E verification across both Workers.

## What We Learned
Real-time phone UX lives and dies on tail latency, turn-taking, and STT hygiene. Prompt engineering for spoken telephony requires strict anti-repetition, explicit uncertainty honesty, and handling busy/callback exits cleanly.

## What's Next
- Compare Google Chirp3-HD against ElevenLabs Flash v2.5 on dual-channel real-phone recordings.
- Add inline browser playback of authenticated dual-channel Twilio recordings directly in the Call Legs drawer.
- Wire full automatic outbound callbacks when a business asks to be called back in an hour.

## Judge Quick-Test Guide
1. **Live Phone Test (Recommended)**: Open https://linguarelay.kittenlabs-hq.workers.dev, choose a scenario card, and click **Get Pairing PIN & Start**. Dial **`+1 (830) 445-7314`** and enter the 4-digit PIN. Try speaking English, Mandarin, or switching mid-call, try asking an off-topic question, or send a private whisper from the browser.
2. **No-Phone Web Simulator**: On the call cockpit, expand **No phone handy? Open Web Simulator**, click **Start Simulator Call**, and test IVR Auto-DTMF, ambiguous base-price quotes, and 1-click scoped follow-up.

## Demo Video Shot List (< 3 min, Live Real-Phone Audio, Zero PPT Slides)
1. **0:00-0:20**: Open the live web console on screen, pick "Dog Grooming Booking", click **Get Pairing PIN & Start** (show the huge `+1 (830) 445-7314` + PIN hero banner).
2. **0:20-1:20**: Dial `+1 (830) 445-7314` on speakerphone, enter the 4-digit PIN live. Roleplay the business with real audio: give an ambiguous base price (`"$60 base price, depends on coat"`) and watch the checklist mark it **Unclear**, not Confirmed.
3. **1:20-2:00**: Type a private whisper in another language (e.g., Chinese) in the browser console; show it NEVER leaks verbatim into TTS, yet the AI naturally asks for the exact all-in total and cancellation window.
4. **2:00-2:40**: Switch languages or test a curveball off-topic question, then confirm all 4 items, show the live evidence quotes in the checklist, and export the `.txt` receipt / `.ics` calendar invite.
