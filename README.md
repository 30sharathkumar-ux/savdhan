# Savdhan

**AI can clone a voice. It can't clone a secret.**

Savdhan helps people recognise and stop a scam call while it is happening, before any money or personal details are lost. It works in the browser, on the phone the person already has, with no account and no app install.

**Challenge vertical:** scam prevention, **hook stage**. Savdhan focuses on the cloned-voice "family emergency" call, where a scammer pretends to be a relative in trouble and pushes for money before the victim can check.

---

## The problem

Scammers in India now use a short clip of someone's voice from social media to clone it. They call a parent or grandparent pretending to be a son, daughter or grandchild in trouble:

> "Papa, I had an accident. Don't tell Mummy. Send money on UPI right now."

The voice sounds right. The caller creates panic, demands secrecy, keeps the victim on the line and pushes for an immediate payment.

We chose the **hook stage** of the scam cycle, focused on this **cloned-relative "family emergency" call**. The same engine also flags fake police and "digital arrest" pressure, but the relative-voice scam is the one we go deep on.

## Who it is for

People who are scared, rushed and often not comfortable with technology, such as elderly parents and first-time smartphone users. They need help in the moment, not afterwards. So every screen has one clear message and one big action, large text (22px and up in Simple mode), buttons at least 64px tall, high contrast and no jargon. Every warning ends with someone to contact: a trusted person, or the 1930 helpline.

## Approach and decision-making

The brief said: pick one stage of the scam cycle, go deep, and help people stop the scam before money or data is lost. These are the choices we made and why.

- **The hook stage, not the approach.** The hook is when the pressure is on and the money is about to move: a familiar voice, panic, secrecy and a demand to pay now. Help at this moment can stop the loss directly.
- **Recognise tactics, not voices.** Savdhan does not detect cloned or AI-generated voices, and it does not try to. A cloned voice can sound exactly right. The tactics behind it (urgency, secrecy, a payment demand, a "new number" story) stay the same, and those can be spotted in the words alone.
- **Deterministic rules for the risk score.** Scoring uses fixed English, Hinglish and Hindi patterns with fixed weights (see [How it works](#how-it-works)). It runs entirely on the phone, works without an internet connection, and gives the same answer every time. Every warning shows the exact words that triggered it, so the result can be explained and checked. No AI model, external API or server is involved in scoring.
- **An independent identity check: the Savdhan Code.** Rules can only flag pressure; they cannot prove who is calling. So families share a secret once, and each phone shows a 6-digit code that changes every 30 seconds. Asking a caller for their code checks identity through a separate channel, one a voice clone cannot copy. A wrong code is treated as a scam. A correct code confirms identity, but a request for money is still flagged.
- **Designed for a scared, rushed user.** Simple mode asks three yes/no questions with large text and big buttons, and ends with one-tap actions: call or WhatsApp a trusted person, or call 1930. Scammers win by isolating the victim, so breaking that isolation is a core feature.
- **Link out, do not pretend.** Savdhan is not connected to 1930, banks or government portals. It sends people to the official channels.

## Features (four routes)

| Route | What it does |
|---|---|
| `/` **Simple mode** | One big button, then three yes/no questions (optionally read aloud). A full-screen red, amber or green verdict, then one-tap Call or WhatsApp to a saved trusted person, and Call 1930. No network needed. |
| `/call` **Live Call Coach** | Put the suspicious call on speaker. Choose the language the caller is speaking, English (India, `en-IN`) or Hindi (India, `hi-IN`), and the browser's speech recognition turns speech into a live transcript. Savdhan checks it for six scam-hook signals, highlights suspicious phrases, shows the risk level and says what to do next. Includes three **simulated** demo calls (English, Hinglish, fake police) that need no microphone, and a "Check a message" tab for pasted SMS or WhatsApp text. |
| `/family` **Savdhan Code** | Family members pair their phones once (QR code or link). Each phone shows its own 6-digit code that changes every 30 seconds. When someone calls claiming to be family, ask for their code and check it. A wrong code is treated as a scam. A correct code confirms identity, but a request for money is still flagged. `/family?verify=1` opens the checker directly and includes a simulated practice. |
| `/help` **Lost money? Act now** | Golden-hour guidance for someone who has already paid: Call 1930, report at cybercrime.gov.in, call your bank, keep evidence, beware fake "recovery agents", report the number on Sanchar Saathi (Chakshu). A short form builds an incident summary on the phone to copy into a report. |

## How it works

### Scam analysis (deterministic, on the device)

All scoring happens in `src/lib/rules/score.ts`, using fixed English, Hinglish (romanised Hindi) and Hindi (Devanagari script) patterns in `src/lib/rules/patterns.ts`. Devanagari patterns matter because browser recognition set to Hindi writes words in Devanagari, often including English loanwords such as "ओटीपी" (OTP). There is no AI model in this decision, so every result can be explained.

| Signal | Weight | Example phrases |
|---|---|---|
| Payment | 30 | send money, UPI, OTP, PIN, screen share, "paise bhejo" |
| Secrecy | 25 | don't tell anyone, stay on the line, "kisi ko mat batana" |
| Authority | 20 | police, CBI, customs, RBI, courier parcel |
| Fear | 20 | accident, hospital, arrested, account blocked |
| Urgency | 15 | right now, immediately, "abhi", "jaldi" |
| Pretext | 10 | new number, phone broke, friend's phone |

Each signal counts once. Combinations add points (secrecy plus payment: +15; authority plus video call or arrest: +20, flagged as a "digital arrest" pattern). A family claim combined with a payment request tells the user to ask for the Savdhan code. Levels: 0–24 Low, 25–49 Medium, 50–74 High, 75+ Critical. Any OTP, PIN or screen-share request is at least High. The screen shows the level and the exact words that triggered it, never a bare number.

### Savdhan Code (family verification)

- Each family has a 32-byte secret from `crypto.getRandomValues`, stored only in each member's browser (`localStorage`).
- Code = HMAC-SHA256(secret, `memberId:floor(time / 30s)`), truncated to 6 digits (TOTP-style, Web Crypto API).
- Verification accepts the previous, current and next 30-second window to allow for small clock differences.
- A phone only ever shows its own code, never another member's.
- The pairing link puts the secret after `#`, which browsers never send to a server. The secret is never displayed as text.

## Technology

- Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4
- Browser APIs: Web Speech (recognition and read-aloud), Web Crypto, Clipboard, `localStorage`
- `qrcode` for the pairing QR code
- Tests: Node's built-in test runner (`node --test`), no extra test framework
- Hosting: Vercel (static pages). No database, no login, no backend services.

## Run locally

Requirements: Node.js 24 or newer (for built-in WebSocket E2E tests and module hooks).

```bash
npm install
npm run dev            # http://localhost:3000
npm run typecheck      # TypeScript check (next typegen && tsc --noEmit)
npm run lint           # ESLint
npm test               # 142 unit and SSR component tests
npm run test:coverage  # unit/component tests with coverage report
npm run build          # production build of all four routes
npm run test:e2e       # 6 headless Chrome E2E tests against `next start`
```

No environment variables are needed for the current build.

Speech recognition and Web Crypto need a secure context: `localhost` or HTTPS.

## Testing

```bash
npm run check          # typecheck + lint + unit/component tests
npm run test:coverage  # unit and component tests with Node coverage
npm run build && npm run test:e2e  # production server + headless Chrome E2E suite
```

Verified result on the current version: **148 of 148 automated tests pass** (**142** unit/component tests + **6** headless Chrome browser E2E tests), TypeScript check and ESLint report zero errors, and the production build succeeds for `/`, `/call`, `/family`, `/help`, and `/manifest.webmanifest`. GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs all checks on every push and pull request.

| Test file | Tests | What it covers |
|---|---|---|
| `e2e/app.test.ts` | 6 | Production `next start` HTTP, security headers, Web App Manifest & asset checks, headless Chrome user flows for Simple mode + trusted contact `localStorage`, Live Call Coach demo & pasted message check, Savdhan Code creation/QR/verification practice, Help summary non-persistence, keyboard tab navigation, 390px & 1280px overflow, 64px button height, and `prefers-reduced-motion` |
| `src/components/components.test.ts` | 13 | Server-side render tests for all four routes (`/`, `/call`, `/family`, `/help`), Web App Manifest, skip-to-content link, metadata, header navigation (`aria-current`), footer links, Simple mode questions/verdicts, Call Coach & roving `tabIndex`, highlighting, VerifyCaller & IncidentForm privacy defaults, and decorative backdrop masking |
| `src/lib/rules/score.test.ts` | 27 | Stage weights, combinations, overrides, risk levels, coach actions, evidence quotes |
| `src/lib/rules/hindi.test.ts` | 16 | Hindi (Devanagari) and Hinglish examples: fake police and digital arrest, family emergency money requests, OTP and PIN requests, secrecy and urgency, bank impersonation, false positives |
| `src/lib/family/family.test.ts` | 31 | Savdhan Code: 32-byte secret, HMAC-SHA256 codes checked against an RFC 4226 test vector, 30-second rotation, ±1 window tolerance, pairing links (secret kept after `#`), stored family data, cross-platform no-console-log check, and how a failed or matching code affects the risk level |
| `src/lib/call/call.test.ts` | 19 | Speech recognition support and language order, listening and simulated-call session state, pasted-message scoring, phrase highlighting, and UI label coverage |
| `src/lib/call/listener.test.ts` | 12 | Speech recognition controller with a fake recogniser: language set before start, restarts, errors |
| `src/lib/help/summary.test.ts` | 6 | Incident summary for reporting, including that it never asks for OTP, PIN, password or card number |
| `src/lib/contact.test.ts` | 7 | Trusted contact phone/name normalisation, E.164 validation, `localStorage` JSON parsing, and `tel:` / WhatsApp link formatting |
| `src/lib/simple/verdict.test.ts` | 4 | Simple mode question set, yes-count mapping (`RED`/`AMBER`/`GREEN`), and jargon-free verdict copy |
| `src/lib/speech.test.ts` | 3 | Read-aloud speech synthesis availability, `en-IN` voice selection, and error resilience |
| `src/lib/assets.test.ts` | 2 | Savdhan hero and family artwork paths and presence in `public/assets` |
| `src/lib/tabs.test.ts` | 2 | WAI-ARIA tab keyboard navigation (`ArrowRight`, `ArrowLeft`, `Home`, `End`, focus management) |

## Privacy and security

- **Strict browser security policy.** `next.config.ts` enforces `Content-Security-Policy` (`connect-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cross-Origin-Opener-Policy: same-origin`, and `Permissions-Policy` locking down camera, geolocation, payment, and USB.

- **No server processing of user data.** Scam analysis, code generation and the incident summary all run in the browser.
- **No transcripts or recordings are saved.** The transcript lives only in page memory and is cleared on reset or when the page closes.
- **Only two things are stored, both in `localStorage` on the user's own phone:** the trusted contact (name and number) and the family record (family name, member names, secret). Both can be removed in the app.
- **Incident details on `/help` are never stored.** They disappear on reload.
- **Savdhan never asks for OTPs, PINs, passwords or card numbers.**
- **Pasted or spoken text is treated as untrusted data.** It is only matched against patterns, never executed or sent anywhere.
- **Everything simulated is labelled "Simulated".** Demo names and numbers are synthetic.

## Assumptions

- The person has a smartphone or computer with a modern browser. Live listening works best in Chrome; the rest of the app works in any modern browser.
- The suspicious call can be put on speaker near the phone running Savdhan, or the message text can be pasted in.
- Family members set up the Savdhan Code ahead of time by scanning a QR code or opening a link, and keep their phones' date and time set to automatic.
- The person can reach someone they trust, or the 1930 helpline, by phone.
- The scam is happening in India, in English, Hindi or a mix of the two.

## Limitations

- **No voice-clone or deepfake detection.** Savdhan cannot tell whether a voice is real or AI-generated. It recognises the words and pressure tactics scammers use, and gives families a shared secret code to check identity.
- **Rule-based, deterministic analysis.** It can miss scams that use unfamiliar wording, and it can flag innocent conversations that use the same words. A result is a warning, not proof of fraud.
- **Browser speech recognition varies.** It is not available in every browser (it works best in Chrome), it can mishear words, and Hindi support varies by browser. Savdhan does not offer full Hinglish speech recognition: with either language setting, mixed Hindi and English speech may be written down incorrectly or partly missed, and some browsers, including Chrome, send audio to the browser maker's online speech service to turn it into text. Savdhan itself does not upload anything.
- **Savdhan Code depends on device clocks** (about ±30 seconds is tolerated), and on members adding each other with the same name. The pairing QR code and link contain the family secret, so they must be shared only with family.
- **Link-outs only.** Savdhan is not connected to 1930, cybercrime.gov.in, Sanchar Saathi, any bank or any telecom operator. It does not file reports.

## Emergency resources (India)

- **1930**: National Cyber Crime Helpline (financial fraud). Call as soon as possible.
- **https://cybercrime.gov.in**: National Cyber Crime Reporting Portal.
- **https://sancharsaathi.gov.in**: Sanchar Saathi. Report suspected fraud calls and messages through Chakshu.
- **Your bank**: use only the number on your card, in the official app or on the official website.

## Responsible use

Savdhan flags patterns. It does not prove fraud, and it does not replace the police, your bank or official helplines. If you have lost money or shared details, call 1930 and your bank immediately. Do not use Savdhan to monitor anyone without their knowledge.
