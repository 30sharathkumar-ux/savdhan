// Server-side render tests for Savdhan pages, UI components, accessibility landmarks and branding.
// Uses Node's module registerHooks + TypeScript transpiler + react-dom/server with zero extra dependencies.
// Run with: npm test

import { before, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { scoreText } from "../lib/rules/score.ts";

type ResolveContext = { parentURL?: string };
type ResolveResult = { url: string; shortCircuit?: boolean };
type LoadResult = { format: string; source: string; shortCircuit?: boolean };
type Hooks = {
  resolve: (
    specifier: string,
    context: ResolveContext,
    nextResolve: (s: string, c: ResolveContext) => ResolveResult,
  ) => ResolveResult;
  load: (url: string, context: object, nextLoad: (u: string, c: object) => LoadResult) => LoadResult;
};
type RegisterHooksFn = (hooks: Hooks) => void;

const SRC_DIR = fileURLToPath(new URL("..", import.meta.url));
const SRC_URL_PREFIX = pathToFileURL(SRC_DIR).href;

function resolveWithExtensions(basePath: string): string | null {
  for (const candidate of [basePath, `${basePath}.ts`, `${basePath}.tsx`, join(basePath, "index.ts"), join(basePath, "index.tsx")]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

const registerHooks = (nodeModule as { registerHooks?: RegisterHooksFn }).registerHooks;
if (typeof registerHooks !== "function") {
  throw new Error("Node module.registerHooks is required to run component render tests.");
}

const MOCK_LINK_URL = `${SRC_URL_PREFIX}__mock_next_link__.mjs`;
const MOCK_IMAGE_URL = `${SRC_URL_PREFIX}__mock_next_image__.mjs`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/link") return { url: MOCK_LINK_URL, shortCircuit: true };
    if (specifier === "next/image") return { url: MOCK_IMAGE_URL, shortCircuit: true };

    if (specifier.startsWith("@/")) {
      const target = resolveWithExtensions(join(SRC_DIR, specifier.slice(2)));
      if (target) return { url: pathToFileURL(target).href, shortCircuit: true };
    }

    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith(SRC_URL_PREFIX)) {
      const parentDir = dirname(fileURLToPath(context.parentURL));
      const target = resolveWithExtensions(join(parentDir, specifier));
      if (target) return { url: pathToFileURL(target).href, shortCircuit: true };
    }

    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === MOCK_LINK_URL) {
      return {
        format: "module",
        shortCircuit: true,
        source:
          'import React from "react"; export default function Link({ href, children, ...rest }) { return React.createElement("a", { href: typeof href === "string" ? href : String(href), ...rest }, children); }',
      };
    }
    if (url === MOCK_IMAGE_URL) {
      return {
        format: "module",
        shortCircuit: true,
        source:
          'import React from "react"; export default function Image({ src, alt, fill: _fill, preload: _preload, sizes: _sizes, loading: _loading, ...rest }) { return React.createElement("img", { src: typeof src === "string" ? src : "", alt: alt ?? "", ...rest }); }',
      };
    }
    if (url.startsWith(SRC_URL_PREFIX) && (url.endsWith(".tsx") || url.endsWith(".ts")) && !url.endsWith(".test.ts")) {
      const filePath = fileURLToPath(url);
      const source = readFileSync(filePath, "utf8");
      const out = ts.transpileModule(source, {
        fileName: filePath,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      });
      return { format: "module", shortCircuit: true, source: out.outputText };
    }
    return nextLoad(url, context);
  },
});

let HomePage: typeof import("../app/page.tsx").default;
let CallPage: typeof import("../app/call/page.tsx").default;
let callMetadata: typeof import("../app/call/page.tsx").metadata;
let FamilyPage: typeof import("../app/family/page.tsx").default;
let familyMetadata: typeof import("../app/family/page.tsx").metadata;
let HelpPage: typeof import("../app/help/page.tsx").default;
let helpMetadata: typeof import("../app/help/page.tsx").metadata;
let manifestFn: typeof import("../app/manifest.ts").default;
let SiteHeader: typeof import("./SiteHeader.tsx").SiteHeader;
let Footer: typeof import("./Footer.tsx").Footer;
let QuestionScreen: typeof import("./simple/QuestionScreen.tsx").QuestionScreen;
let VerdictScreen: typeof import("./simple/VerdictScreen.tsx").VerdictScreen;
let HomeVisual: typeof import("./simple/HomeVisual.tsx").HomeVisual;
let CallCoach: typeof import("./call/CallCoach.tsx").CallCoach;
let CoachCard: typeof import("./call/CoachCard.tsx").CoachCard;
let HighlightedText: typeof import("./call/HighlightedText.tsx").HighlightedText;
let VerifyCaller: typeof import("./family/VerifyCaller.tsx").VerifyCaller;
let IncidentForm: typeof import("./help/IncidentForm.tsx").IncidentForm;
let Backdrop: typeof import("./backdrop/Backdrop.tsx").Backdrop;

before(async () => {
  ({ default: HomePage } = await import("../app/page.tsx"));
  ({ default: CallPage, metadata: callMetadata } = await import("../app/call/page.tsx"));
  ({ default: FamilyPage, metadata: familyMetadata } = await import("../app/family/page.tsx"));
  ({ default: HelpPage, metadata: helpMetadata } = await import("../app/help/page.tsx"));
  ({ default: manifestFn } = await import("../app/manifest.ts"));
  ({ SiteHeader } = await import("./SiteHeader.tsx"));
  ({ Footer } = await import("./Footer.tsx"));
  ({ QuestionScreen } = await import("./simple/QuestionScreen.tsx"));
  ({ VerdictScreen } = await import("./simple/VerdictScreen.tsx"));
  ({ HomeVisual } = await import("./simple/HomeVisual.tsx"));
  ({ CallCoach } = await import("./call/CallCoach.tsx"));
  ({ CoachCard } = await import("./call/CoachCard.tsx"));
  ({ HighlightedText } = await import("./call/HighlightedText.tsx"));
  ({ VerifyCaller } = await import("./family/VerifyCaller.tsx"));
  ({ IncidentForm } = await import("./help/IncidentForm.tsx"));
  ({ Backdrop } = await import("./backdrop/Backdrop.tsx"));
});

const noopRef = { current: null };

test("all four page routes render with Savdhan branding and zero legacy brand leaks", () => {
  for (const [name, Page] of [
    ["/", HomePage],
    ["/call", CallPage],
    ["/family", FamilyPage],
    ["/help", HelpPage],
  ] as const) {
    const html = renderToStaticMarkup(React.createElement(Page));
    assert.match(html, /Savdhan/, `${name} missing Savdhan brand`);
    assert.ok(!/pehch?aan/i.test(html), `${name} leaked legacy branding`);
    assert.match(html, /<header[\s>]/, `${name} missing header`);
    assert.match(html, /<main id="main-content"/, `${name} missing main landmark`);
    assert.match(html, /href="#main-content"[^>]*>Skip to main content</, `${name} missing skip link`);
    assert.match(html, /<footer[\s>]/, `${name} missing footer`);
  }
});

test("Web App Manifest configures Savdhan standalone home-screen metadata", () => {
  const m = manifestFn();
  assert.equal(m.short_name, "Savdhan");
  assert.equal(m.start_url, "/");
  assert.equal(m.display, "standalone");
  assert.equal(m.background_color, "#080808");
  assert.equal(m.theme_color, "#080808");
});

test("route metadata uses Savdhan branding across /call, /family, and /help", () => {
  for (const meta of [callMetadata, familyMetadata, helpMetadata]) {
    const text = `${String(meta.title ?? "")} ${String(meta.description ?? "")}`;
    assert.match(text, /Savdhan/);
    assert.ok(!/pehch?aan/i.test(text), text);
  }
});

test("SiteHeader marks only the active route with aria-current='page'", () => {
  const html = renderToStaticMarkup(React.createElement(SiteHeader, { current: "/call" }));
  assert.match(html, /aria-label="Savdhan home"/);
  assert.match(html, /href="\/call"[^>]*aria-current="page"/);
  assert.equal(html.match(/aria-current="page"/g)?.length, 1);
  assert.match(html, /href="\/"/);
  assert.match(html, /href="\/family"/);
  assert.match(html, /href="\/help"/);
});

test("Footer links to 1930 and cybercrime.gov.in with honest disclaimer", () => {
  const html = renderToStaticMarkup(React.createElement(Footer));
  assert.match(html, /Savdhan flags patterns, it does not prove fraud/);
  assert.match(html, /href="tel:1930"/);
  assert.match(html, /href="https:\/\/cybercrime\.gov\.in"/);
});

test("HomeVisual renders both artwork variant and simulated fallback cleanly", () => {
  const artworkHtml = renderToStaticMarkup(React.createElement(HomeVisual, { imageAvailable: true }));
  assert.match(artworkHtml, /data-variant="artwork"/);
  assert.match(artworkHtml, /src="\/assets\/savdhan\.jpeg"/);

  const simHtml = renderToStaticMarkup(React.createElement(HomeVisual, { imageAvailable: false }));
  assert.match(simHtml, /data-variant="simulated"/);
  assert.match(simHtml, /Simulated/);
  assert.match(simHtml, /Savdhan: Ask for their Savdhan code before you do anything/);
});

test("QuestionScreen renders progressbar semantics and large YES/NO buttons", () => {
  const html = renderToStaticMarkup(
    React.createElement(QuestionScreen, {
      index: 1,
      total: 3,
      question: "Are they telling you to keep this secret?",
      headingRef: noopRef,
      onAnswer: () => {},
    }),
  );
  assert.match(html, /role="progressbar"/);
  assert.match(html, /aria-valuemin="1"/);
  assert.match(html, /aria-valuemax="3"/);
  assert.match(html, /aria-valuenow="2"/);
  assert.match(html, /Question 2 of 3/);
  assert.match(html, /data-testid="answer-yes"/);
  assert.match(html, /data-testid="answer-no"/);
});

test("VerdictScreen renders RED, AMBER, and GREEN verdicts with live region and help links", () => {
  for (const [verdict, yesCount] of [
    ["RED", 2],
    ["AMBER", 1],
    ["GREEN", 0],
  ] as const) {
    const html = renderToStaticMarkup(
      React.createElement(VerdictScreen, { verdict, yesCount, headingRef: noopRef }),
    );
    assert.match(html, new RegExp(`data-verdict="${verdict}"`));
    assert.match(html, /aria-live="polite"/);
    assert.match(html, new RegExp(`You answered YES to ${yesCount} of 3 questions`));
    assert.match(html, /Check their Savdhan code/);
    assert.match(html, /href="tel:1930"/);
  }
});

test("CoachCard renders waiting state and scored risk levels without exposing bare numbers", () => {
  const emptyResult = scoreText("");
  const waitingHtml = renderToStaticMarkup(
    React.createElement(CoachCard, {
      result: emptyResult,
      waiting: true,
      waitingText: "Waiting for words",
    }),
  );
  assert.match(waitingHtml, /data-level="WAITING"/);
  assert.match(waitingHtml, /Waiting for words/);

  const familyScam = scoreText("Papa, I had an accident. Send money on UPI right now. Don't tell Mummy.");
  const criticalHtml = renderToStaticMarkup(
    React.createElement(CoachCard, {
      result: familyScam,
      waiting: false,
      waitingText: "Waiting",
    }),
  );
  assert.match(criticalHtml, /data-level="CRITICAL"/);
  assert.match(criticalHtml, /aria-live="polite"/);
  assert.match(criticalHtml, /Ask for their Savdhan code/);
  assert.match(criticalHtml, /data-testid="warning-signs"/);
  // Numeric riskScore (e.g. 100) must never be shown to the user.
  assert.ok(!criticalHtml.includes(`>${familyScam.riskScore}<`), "bare numeric score should not render");
});

test("HighlightedText wraps matched quotes in <mark> with screen-reader explanations", () => {
  const text = "Hello Papa, send money now";
  const result = scoreText(text);
  const html = renderToStaticMarkup(
    React.createElement(HighlightedText, { text, indicators: result.indicators }),
  );
  assert.match(html, /<mark data-stage="PAYMENT"/);
  assert.match(html, /class="sr-only"> \(warning sign: Asking for money, OTP or PIN\)<\/span>/);
  const stripped = html.replace(/<span class="sr-only">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, "");
  assert.equal(stripped, text);
});

test("VerifyCaller renders practice and verification forms with Savdhan branding", () => {
  const unsetupHtml = renderToStaticMarkup(
    React.createElement(VerifyCaller, {
      secret: null,
      members: [],
      onAddMember: () => null,
    }),
  );
  assert.match(unsetupHtml, /data-testid="verify-needs-family"/);
  assert.match(unsetupHtml, /data-testid="practice-real"/);
  assert.match(unsetupHtml, /data-testid="practice-scammer"/);

  const pairedHtml = renderToStaticMarkup(
    React.createElement(VerifyCaller, {
      secret: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      members: [{ id: "rohan", name: "Rohan" }],
      onAddMember: () => null,
    }),
  );
  assert.match(pairedHtml, /data-testid="verify-form"/);
  assert.match(pairedHtml, /What is your Savdhan code\?/);
});

test("CallCoach and IncidentForm enforce accessible tabs, simulated demos, and privacy warnings", () => {
  const coachHtml = renderToStaticMarkup(React.createElement(CallCoach));
  assert.match(coachHtml, /role="tablist"/);
  assert.match(coachHtml, /data-testid="tab-listen"/);
  assert.match(coachHtml, /id="tab-listen"[^>]*tabIndex="0"/i);
  assert.match(coachHtml, /id="tab-message"[^>]*tabIndex="-1"/i);
  assert.match(coachHtml, /data-testid="tab-message"/);
  assert.match(coachHtml, /data-testid="demo-family-en"/);
  assert.match(coachHtml, /data-testid="demo-family-hi"/);
  assert.match(coachHtml, /data-testid="demo-digital-arrest"/);
  assert.match(coachHtml, /Savdhan never asks for your OTP|Savdhan will never ask for your OTP/);

  const formHtml = renderToStaticMarkup(React.createElement(IncidentForm));
  assert.match(formHtml, /autoComplete="off"/i);
  assert.match(formHtml, /Never type your OTP, PIN, password or card number here/);
  assert.match(formHtml, /data-testid="generate-summary"/);
});

test("Backdrop stays hidden from assistive tech and uses masked placeholder numbers only", () => {
  for (const variant of ["home", "call", "family", "help"] as const) {
    const html = renderToStaticMarkup(React.createElement(Backdrop, { variant }));
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, new RegExp(`data-variant="${variant}"`));
    assert.ok(!/\b\d{10}\b/.test(html), "backdrop must never show a complete 10-digit phone number");
  }
});
