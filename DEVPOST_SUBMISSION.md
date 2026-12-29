# LinguaRelay - Devpost Submission Draft (Track 1)

> All copy below is ready to paste into the Twilio Voice AI Hackathon submission form on Devpost (deadline: 2027-01-25 17:00 PST; live service required through 2027-02-16).

## Project Name
LinguaRelay

## Elevator Pitch (Tagline)
Cross-language and accessible AI phone proxy that turns spoken calls into evidence-backed commitment checklists with auto language detection and isolated native-language whispers.

## Track
Track 1: The Voice AI Agent

## Live Links
- **Live Demo URL**: https://linguarelay.kittenlabs-hq.workers.dev
- **Live Judge Phone Number**: `+1 (830) 445-7314` (enter the 4-digit pairing PIN from the web console)
- **GitHub Repository**: https://github.com/kittenlabsxrm-web/linguarelay
- **Demo Video**: https://youtu.be/6c1yu7Pmmb4

## Built With
`twilio`, `twilio-conversationrelay`, `cloudflare-workers`, `durable-objects`, `sqlite`, `deepgram`, `elevenlabs-flash-v2.5`, `google-chirp3-hd`, `groq`, `qwen`, `typescript`, `websockets`

## Inspiration
Non-native speakers, deaf and hard-of-hearing users, and people with phone anxiety often dread routine calls to groomers, clinics, mechanics, or restaurants. Existing voice AI translators simply stream words and write optimistic summaries, which fail silently when a receptionist says "probably Thursday" or "base price starts at $60 before surcharges." We wanted a phone proxy you can actually hold accountable.

## What It Does
- **2-Step Scenario Flow**: Pick a scenario card (dog grooming, auto checkup, or dinner booking) and start in one click with zero manual language setup.
- **12-Language Native Console -> Fluent English / Nova-3 Voice**: Read live translated transcripts and send private whispers in 12 native languages (including Chinese, Japanese, Korean, Spanish, French, German, Italian, Portuguese, Hindi, and Vietnamese), while LinguaRelay speaks to businesses over the phone in fluent English (ElevenLabs Flash v2.5 + Deepgram `nova-3-general`) or any of 7 verified Nova-3 call-voice locales (`en-US`, `es-US`, `fr-FR`, `de-DE`, `it-IT`, `pt-BR`, `hi-IN`).
- **Private Native-Language Whisper Queue**: Type instructions in your own language during a live call. Whispers sit in a physically isolated queue (`waiting_turn -> applied | superseded`) so raw user text never leaks verbatim into outbound TTS.
- **Context-Aware Evidence-Backed Audit Table**: Passes the previous agent question to resolve short contextual replies (`"Yes."`), normalizes boolean polarity and generic-to-specific same-day time refinement (`"Thursday Afternoon Slot"` -> `"Thursday at 3:00 PM"`) to prevent false conflicts, forces hedged answers ("maybe", "around", "base price") to `ambiguous`, and keeps cancellation fees separate from total price.
- **IVR Auto-DTMF & Gap Recovery**: Automatically sends `sendDigits` on automated menus, launches 1-click follow-ups scoped strictly to unresolved items, schedules Durable Object Alarms for short-notice re-confirmation, supports opt-in dual-channel recording (`ENABLE_CALL_RECORDING="true"`), and exports `.txt` receipts and `.ics` calendar invites.

## How We Built It
- **Twilio ConversationRelay (ElevenLabs Flash v2.5 + Deepgram `nova-3-general`)**: Streams live STT/TTS over WebSockets with `turnDetection="false"`, `speechTimeout="700"`, barge-in interruption handling, and opt-in dual-channel recording via `/twilio/recording`.
- **Cloudflare Workers + SQLite Durable Objects (`TaskSessionDO`)**: Persists task state, checklist evidence, isolated whispers, transcripts, call legs, and idempotent alarm scheduling with WebSocket Hibernation.
- **Sub-230ms Voice Pipeline**: Pairs `qwen/qwen3.8-27b` SSE streaming (**177-226ms** live turn latency measured across real PSTN calls) with synchronous deterministic slot extraction (~0.5ms) and non-blocking `ctx.waitUntil()` hybrid LLM extraction that injects `prevAssistantText` and deduplicates same-utterance updates.

## Challenges We Ran Into
1. **Hidden Reasoning Latency**: Early tests with a reasoning model (`openai/gpt-oss-120b`) plus serial LLM extraction created 3 to 6 seconds of dead air per turn. Switching to `qwen/qwen3.8-27b` and moving extraction off the critical path cut live PSTN turn latency to 177-226ms.
2. **Dual-Channel `<Start><Recording>` Suppressing Inbound Prompts**: Live calls with `<Start><Recording channels="dual">` before `<Connect><ConversationRelay>` connected with zero Twilio Debugger errors (`64xxx` empty) and captured crystal-clear caller waveforms in the downloaded WAV files, yet silently suppressed 100% of inbound ConversationRelay `prompt` events on 2/2 calls (vs 3/3 working without recording). Gating recording behind `ENABLE_CALL_RECORDING="true"` (off by default) restored instant turn delivery.
3. **Account-Level STT Restrictions (`64101`) & Mandarin `nova-2` Stalls**: New Twilio ConversationRelay accounts reject `transcriptionProvider="google"` (`64101`), while Deepgram `nova-2-general` stalled on Mandarin telephony audio. Scoping live phone voice to verified Deepgram `nova-3-general` + ElevenLabs Flash v2.5 locales while keeping all 12 languages in our sub-300ms console translation and private whisper layer gave us rock-solid calls with zero loss of accessibility.
4. **Context-Aware Slot Reconciliation & False Conflicts**: Short replies like `"Yes."` or refined times like `"Thursday at 3:00 PM"` after `"Thursday Afternoon Slot"` initially caused missed confirmations or false conflicts. Adding `prevAssistantText` context, boolean polarity normalization, and generic-to-specific same-day time refinement eliminated both.

## Accomplishments That We're Proud Of
- Zero-cost `$0.00` out-of-pocket build using Twilio Hackathon promo credits and Cloudflare edge SQLite Durable Objects.
- Verified real PSTN performance: 10-turn live English call running at 177-226ms per turn with smooth barge-in interruptions and zero stalls.
- Clean 2-step consumer interface with 12-language console translation, 24/24 passing unit tests, and live cross-language E2E verification (`4/4` checklist slots confirmed with live Chinese translations).

## What We Learned
Real-time phone UX lives and dies on tail latency, turn-taking, and STT hygiene. Always validate telephony assumptions with raw dual-channel recordings, Twilio Debugger logs, and automated E2E reconciliation tests.

## What's Next
- Investigate upstream `<Start><Recording>` + ConversationRelay prompt interaction with Twilio support for always-on dual-channel recording.
- Expand live phone-call languages as Deepgram `nova-3` telephony streaming matures for CJK locales.
- Wire full automatic outbound callbacks when a business asks to be called back in an hour.

## Judge Quick-Test Guide
1. **Live Phone Test (Recommended)**: Open https://linguarelay.kittenlabs-hq.workers.dev, choose a scenario card, and click **Get Pairing PIN & Start**. Dial **`+1 (830) 445-7314`** and enter the 4-digit PIN. Speak English on the phone (roleplaying the business receptionist) while using the browser console in your native language (e.g., Chinese or English) to watch live translations and send private whispers.
2. **No-Phone Web Simulator**: On the call cockpit, expand **No phone handy? Open Web Simulator**, click **Start Simulator Call**, and test IVR Auto-DTMF, ambiguous base-price quotes, and 1-click scoped follow-up.

## Demo Video Shot List (< 3 min, Live Real-Phone Audio, Zero PPT Slides)
1. **0:00-0:20**: Open the live web console on screen (in Chinese or English), pick "Dog Grooming Booking", click **Get Pairing PIN & Start** (show the huge `+1 (830) 445-7314` + PIN hero banner).
2. **0:20-1:20**: Dial `+1 (830) 445-7314` on speakerphone, enter the 4-digit PIN live. Roleplay the business in English with real audio: give an ambiguous base price (`"$60 base price, depends on coat"`) and watch the checklist mark it **Unclear**, not Confirmed.
3. **1:20-2:00**: Type a private whisper in Chinese in the browser console; show it NEVER leaks verbatim into English TTS, yet the AI naturally asks for the exact all-in total and cancellation window while live Chinese translations appear in the console.
4. **2:00-2:40**: Ask an off-topic question or barge in mid-sentence, then confirm all 4 items, show the live evidence quotes in the checklist, and export the `.txt` receipt / `.ics` calendar invite.
