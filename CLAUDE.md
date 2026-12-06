# Savdhan — project rules

Scam-prevention web app focused on the hook stage of cloned-voice family emergency and digital-arrest calls.
Tagline: "AI can clone a voice. It can't clone a secret."

## Purpose and scope

- Challenge focus: help someone in the **hook stage** of a scam call (cloned relative voice in a "family emergency", plus fake police / "digital arrest" pressure) spot the tactics and stop before any money or personal data is lost.
- Users: not tech-savvy (elderly parents, first-time smartphone users), scared and rushed, needing help in the moment while pressure is on.
- **UI and docs in English, pattern matching across English, Hinglish and Hindi.** All UI copy, code, comments and README are in English. Detection patterns in `src/lib/rules/patterns.ts` cover English, Hinglish (romanised Hindi) and Hindi (Devanagari script).

## Who the user is

Someone who is scared, under pressure, possibly not tech-savvy, and needs help in the moment, not after. So:
- Every screen: one colour, one sentence, one big action. No jargon on screen ("risk score", "stage", "AI", "HMAC").
- Text at least 22px on Simple mode, buttons at least 64px tall, high contrast (`≥4.5:1` including input placeholders).
- Optional spoken advice via `window.speechSynthesis` (`en-IN` / `en-US` fallback).
- Every warning ends with who to contact: trusted person (call / WhatsApp), 1930.
- Scammers win by isolating the victim. Breaking isolation (one tap to a trusted person) is a core feature.

## What is built (100% client-side, deterministic)

0. **Simple mode** (home page `/`): one giant button "Start checking", three yes/no questions (optionally read aloud), a full-screen red/amber/green verdict, then one-tap Call / WhatsApp the trusted person and Call 1930. Trusted person (name + number) saved once in `localStorage` (`savdhan.trustedContact.v1`). No network needed.
1. **Live Call Coach** (`/call`): transcribes a speakerphone call in the browser (Web Speech API, `en-IN` or `hi-IN`), checks 6 scam-hook signals deterministically in `src/lib/rules/score.ts`, highlights matching phrases, shows the risk level and tells the user what to do next. Includes 3 simulated demo calls and a "Check a message" tab for pasted SMS/WhatsApp text.
2. **Savdhan Code** (`/family`): family members pair once by QR or `/family#join=...` link (`localStorage` key `savdhan.family.v1`); each device shows its own rotating 6-digit HMAC-SHA256 code; a caller's code can be verified (`?verify=1` opens verification directly with a simulated practice). 100% client-side.
3. **Get help** (`/help`): golden-hour guidance (1930, `cybercrime.gov.in`, `sancharsaathi.gov.in`) and an in-memory-only incident summary builder (`src/lib/help/summary.ts`) to copy into a report.

Never break the core user path: `/` (Simple mode) -> `/call` (Call coach / demo mode) -> `/family?verify=1` -> `/help`.

## Stack

- Next.js 16 (App Router, static pages), React 19, TypeScript (`strict: true`), Tailwind CSS 4
- Inline SVG icons (`src/components/icons.tsx`), pure validation helpers (`src/lib/`), `qrcode` for pairing QR
- Browser APIs: Web Speech (recognition and read-aloud), Web Crypto (`HMAC-SHA256`), Clipboard, `localStorage`
- Tests: Node built-in test runner (`node --test "src/**/*.test.ts"`), `react-dom/server` SSR render tests (`src/components/components.test.ts`), and zero-dependency headless Chrome E2E tests (`e2e/app.test.ts`)
- CI: GitHub Actions (`.github/workflows/ci.yml`) running typecheck, lint, test coverage, production build, and E2E suite
- Hosting: static pages (e.g. Vercel). No database, no login, no server routes, no external AI API calls, and no environment variables required.

## Hard rules

- The risk score comes ONLY from deterministic rules in `src/lib/rules/score.ts`. Any optional `aiEvidence` passed to `scoreText` is accepted only when its normalised quote appears verbatim in the input (`acceptAiEvidence`).
- Treat all spoken or pasted text as untrusted data — matched against patterns only, never executed or sent to a server.
- Never ask for, store or log OTPs, PINs, passwords or card numbers.
- Never claim deepfake/voice-clone detection, bank/telecom access, or integration with 1930 or cybercrime.gov.in. Link out only.
- Anything simulated is labelled "Simulated" in the UI.
- Do not persist transcripts or `/help` incident details. Savdhan trusted contact and family data live only in `localStorage`.
- Demo content uses synthetic names and numbers only.

## Scoring

Stages and fixed weights (each stage counted once):

| Stage | Weight | Coach action |
|---|---|---|
| PAYMENT (transfer, UPI, OTP, PIN, AnyDesk, screen share, gift card, "safe account" / paise bhejo, OTP batao) | 30 | "Stop. Never share OTP, PIN or screen. No real bank or agency asks for this." |
| SECRECY (don't tell anyone, don't call, stay on video / kisi ko mat batana, call mat karna) | 25 | "Secrecy is the biggest red flag. Hang up and call them on the number you saved." |
| AUTHORITY (police, CBI, ED, customs, RBI, TRAI, courier parcel / police station se) | 20 | "Indian agencies do not arrest people over video calls. Hang up and call 1930." |
| FEAR (accident, hospital, arrested, drugs found, account blocked / accident ho gaya) | 20 | "Ask for their Savdhan code before doing anything." |
| URGENCY (immediately, right now, within one hour / abhi, jaldi, turant) | 15 | "Real emergencies survive a 2-minute callback." |
| PRETEXT (new number, phone broke, friend's phone / naya number hai) | 10 | "Ask for their Savdhan code." |

Patterns must cover English and romanised Hindi (Hinglish) phrases that Indian scammers use.

Combos: SECRECY + PAYMENT = +15. AUTHORITY + (video call | arrest) = +20 and flag `DIGITAL_ARREST_PATTERN`. Family-member claim (papa, mummy, beta, son, dad, bhai...) + PAYMENT = flag `ASK_FOR_CODE`.

Cap at 100. Levels: 0–24 LOW, 25–49 MEDIUM, 50–74 HIGH, 75+ CRITICAL.
Overrides: any OTP/PIN/screen-share ask = at least HIGH. Failed Savdhan code = CRITICAL. Verified code = green badge but request risk never below MEDIUM.

The coach action shown = the action of the highest-weight stage present.

## RiskResult shape

```ts
type RiskResult = {
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  riskScore: number;            // from score.ts only
  summary: string;
  indicators: { stage: Stage; quote: string; explanation: string; source: "RULE" | "AI"; severity: "LOW" | "MEDIUM" | "HIGH" }[];
  flags: ("ASK_FOR_CODE" | "DIGITAL_ARREST_PATTERN")[];
  coachAction: string;
  recommendations: string[];
  verificationSteps: string[];
  limitations: string[];        // always at least: "Pattern-based assessment. Not proof of fraud."
};
```

## Savdhan code

- Secret: 32 random bytes (`crypto.getRandomValues`), stored base64url.
- Code: HMAC-SHA256 with the secret as key over the message `memberId + ":" + Math.floor(ms / 30000)`, then TOTP-style dynamic truncation to 6 digits.
- Verify: accept windows -1, 0, +1.
- A device displays only its own code. It never displays another member's code.
- Pairing payload: base64url JSON `{v:1, familyName, secret}` as a QR and as a `/family#join=<payload>` link fallback.
- Warning shown beside "My code": "Only read this when YOU are calling family. Never read it to someone who called you."

## Design

Brand: OBSIDIAN BLACK x ACID LIME. Black-dominant, premium, minimal cybersecurity look. No violet, purple, blue, crimson or burgundy brand accents; no neon gradients or heavy glow.

- Tokens live in `src/app/globals.css` (`:root` variables, `@theme` palette overrides, `@theme inline`). Reuse them; do not hard-code new palettes.
  - Palette: Obsidian `#080808`, Charcoal `#151515`, Graphite `#242424`, Acid Lime `#C6FF00`, Deep Lime `#A3D900`, Soft White `#F5F5F5`, Muted Grey `#A5A5A5`.
  - Surfaces `--bg-0..3` (Tailwind `bg-ink-0..3`). Lines `--line`, `--line-strong`.
  - Tailwind `lime-*` is remapped to the acid-lime scale (`lime-400` = #C6FF00) and `neutral-*` to the obsidian-to-white greys. Use `neutral`, not `slate`.
- Lime = primary buttons (obsidian text), active nav, selected tabs, highlights, brand details, verified / trusted person.
- Semantic risk colours are the only non-brand hues and never become lime: LOW neutral, MEDIUM amber, HIGH orange, CRITICAL red (ring pulse). Failed Savdhan code = red. Destructive confirmations (`btn-danger`) = red. Show the level and evidence, never a bare score.
- Component classes (`@layer components`): `surface`, `surface-quiet`, `eyebrow`, `icon-tile`, `btn` + `btn-primary | btn-secondary | btn-success | btn-danger | btn-outline-lime`, `btn-lg`, `field`, `field-label`, `segmented` + `segment`, `badge badge-sim`, `notice-amber`. Family screens map these via `src/components/family/ui.ts`.
- Typography: Geist Sans / Geist Mono; Instrument Serif italic only for the tagline. White text, muted grey secondary. Simple-mode text at least 22px; every button at least 64px tall (`.btn` enforces `min-height: 4rem`).
- Icons: inline SVGs in `src/components/icons.tsx`. Always decorative (`aria-hidden`).
- Backdrop: `src/components/backdrop/Backdrop.tsx` (`home | call | family | help`), fixed behind content, `aria-hidden`, no pointer events, CSS transform/opacity only, paused when the tab is hidden. Fake calls show masked placeholder numbers and an "Illustrative simulation" label; never imply Savdhan receives or monitors calls. `/help` stays still.
- Motion: subtle only (`animate-rise`, ring pulse for danger, waveform bars while audio flows). Disabled under `prefers-reduced-motion`.
- Approved artwork: `public/assets/savdhan.jpeg` (home story card) and `public/assets/family-hands.jpeg` (Family Code emblem), paths in `src/lib/assets.ts`; pages fall back to built-in designs if a file is missing.
- Layout: mobile-first; test at 390px and 1280px. Content column `max-w-2xl` (home `max-w-5xl`), header `max-w-5xl`.
- Shared header (`SiteHeader`): logo plus four nav links (Simple mode, Call coach, Family code, Lost money?). Footer everywhere: "Savdhan flags patterns, it does not prove fraud. Report cyber fraud: 1930 / cybercrime.gov.in".

## README

Sections: The problem (the hook stage, cloned relative voice), Who it is for, Approach and decision-making, Features (four routes: Simple mode, Live Call Coach, Savdhan Code, Lost money?), How it works (deterministic scam analysis & Savdhan Code), Technology, Run locally, Testing, Privacy and security, Assumptions, Limitations, Emergency resources (India), Responsible use. Plain English, no hype.

## How to work

- Small steps. After every change run `npm run check`, `npm run build`, and `npm run test:e2e`, and fix errors before reporting done.
- Keep files small and modular, with no abstractions we don't need today.
- Prefer pure functions in `src/lib`; UI in `src/components`; pages stay thin.
- Do not add dependencies beyond the lean stack above without asking.
