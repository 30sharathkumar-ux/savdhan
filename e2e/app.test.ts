// End-to-end browser & production server tests for Savdhan.
// Runs against `next start` using headless Chrome over CDP (Node 24 built-in WebSocket + fetch; zero extra deps).
// Run with: npm run build && npm run test:e2e

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Google\\Chrome\\Application\\chrome.exe") : "",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ];
  for (const p of candidates) {
    if (p && existsSync(p)) return p;
  }
  if (process.platform !== "win32") {
    for (const cmd of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) {
      const res = spawnSync("which", [cmd], { encoding: "utf8" });
      const found = res.stdout?.trim();
      if (res.status === 0 && found && existsSync(found)) return found;
    }
  }
  throw new Error("No Chrome/Chromium binary found. Set CHROME_PATH to run browser E2E tests.");
}

function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") return reject(new Error("Failed to bind ephemeral port"));
      srv.close((err) => (err ? reject(err) : resolve(addr.port)));
    });
  });
}

async function waitForHttp(url: string, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server still booting.
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function killTree(proc: ChildProcess | undefined) {
  if (!proc?.pid) return;
  try {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      proc.kill("SIGKILL");
    }
  } catch {
    // Already exited.
  }
}

type CdpReply = { id?: number; method?: string; params?: Record<string, unknown>; result?: unknown; error?: { message: string } };

class CdpClient {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  private sessionId = "";
  readonly errors: string[] = [];

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data)) as CdpReply;
      if (msg.id !== undefined) {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.error) entry.reject(new Error(msg.error.message));
        else entry.resolve(msg.result);
        return;
      }
      if (msg.method === "Runtime.exceptionThrown") {
        this.errors.push(`Runtime exception: ${JSON.stringify(msg.params)}`);
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        this.errors.push(`Console error: ${JSON.stringify(msg.params.args)}`);
      }
    });
  }

  static async connect(browserWsUrl: string): Promise<CdpClient> {
    const ws = new WebSocket(browserWsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener("open", () => resolve(), { once: true });
      ws.addEventListener("error", () => reject(new Error("Failed to connect to Chrome DevTools WebSocket")), { once: true });
    });
    const client = new CdpClient(ws);
    const created = (await client.sendBrowser("Target.createTarget", { url: "about:blank" })) as { targetId: string };
    const attached = (await client.sendBrowser("Target.attachToTarget", {
      targetId: created.targetId,
      flatten: true,
    })) as { sessionId: string };
    client.sessionId = attached.sessionId;
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Emulation.setEmulatedMedia", { features: [] });
    return client;
  }

  private sendBrowser(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, sessionId: this.sessionId, method, params }));
    });
  }

  async eval<T>(expression: string): Promise<T> {
    const res = (await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result?: { value?: T }; exceptionDetails?: { text?: string; exception?: { description?: string } } };
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text ?? "Evaluation error");
    }
    return res.result?.value as T;
  }

  async goto(url: string): Promise<void> {
    await this.send("Page.navigate", { url });
    await this.waitUntil(() =>
      this.eval<boolean>(
        `document.readyState === "complete" && location.href.startsWith(${JSON.stringify(url.split("#")[0].split("?")[0])})`,
      ),
    );
  }

  async waitUntil(fn: () => Promise<boolean>, timeoutMs = 15_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await fn()) return;
      await new Promise((r) => setTimeout(r, 80));
    }
    throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
  }

  async waitForSelector(selector: string, timeoutMs = 15_000): Promise<void> {
    await this.waitUntil(
      () => this.eval<boolean>(`Boolean(document.querySelector(${JSON.stringify(selector)}))`),
      timeoutMs,
    );
  }

  async click(selector: string): Promise<void> {
    await this.waitForSelector(selector);
    const clicked = await this.eval<boolean>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return false;
      el.click();
      return true;
    })()`);
    assert.equal(clicked, true, `Could not click ${selector}`);
  }

  async fill(selector: string, value: string): Promise<void> {
    await this.waitForSelector(selector);
    await this.eval<void>(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) throw new Error("Missing element: " + ${JSON.stringify(selector)});
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
      setter?.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    })()`);
  }

  async setViewport(width: number, height: number, mobile = false): Promise<void> {
    await this.send("Emulation.setDeviceMetricsOverride", {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    });
  }

  async close(): Promise<void> {
    try {
      await this.sendBrowser("Browser.close");
    } catch {
      // Ignore if already closing.
    }
    this.ws.close();
  }
}

let serverProc: ChildProcess | undefined;
let chromeProc: ChildProcess | undefined;
let chromeUserDir = "";
let baseUrl = "";
let cdp: CdpClient;

before(async () => {
  if (!existsSync(join(ROOT, ".next", "BUILD_ID"))) {
    throw new Error("Production build missing (.next/BUILD_ID). Run 'npm run build' before 'npm run test:e2e'.");
  }

  const appPort = await getFreePort();
  const cdpPort = await getFreePort();
  baseUrl = `http://127.0.0.1:${appPort}`;

  const nextBin = join(ROOT, "node_modules", "next", "dist", "bin", "next");
  serverProc = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(appPort)], {
    cwd: ROOT,
    stdio: ["ignore", "pipe", "pipe"],
  });
  await waitForHttp(`${baseUrl}/`);

  const chromePath = findChrome();
  chromeUserDir = mkdtempSync(join(tmpdir(), "savdhan-e2e-"));
  chromeProc = spawn(
    chromePath,
    [
      "--headless=new",
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${chromeUserDir}`,
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`);
  const versionRes = await fetch(`http://127.0.0.1:${cdpPort}/json/version`);
  const { webSocketDebuggerUrl } = (await versionRes.json()) as { webSocketDebuggerUrl: string };
  cdp = await CdpClient.connect(webSocketDebuggerUrl);
  await cdp.setViewport(1280, 800, false);
});

after(async () => {
  if (cdp) await cdp.close();
  killTree(chromeProc);
  killTree(serverProc);
  if (chromeUserDir) {
    try {
      rmSync(chromeUserDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
    } catch {
      // Ignore transient Windows file locks on temp Chrome profile.
    }
  }
});

test("production HTTP server serves all four routes, manifest, security headers, and artwork cleanly", async () => {
  for (const route of ["/", "/call", "/family", "/help"]) {
    const res = await fetch(`${baseUrl}${route}`);
    assert.equal(res.status, 200, route);
    assert.match(res.headers.get("content-security-policy") ?? "", /default-src 'self'/);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.match(res.headers.get("permissions-policy") ?? "", /microphone=\(self\)/);
    assert.equal(res.headers.get("cross-origin-opener-policy"), "same-origin");
    const html = await res.text();
    assert.match(html, /Savdhan/, route);
    assert.ok(!/pehch?aan/i.test(html), `${route} leaked legacy brand`);
  }

  const manifestRes = await fetch(`${baseUrl}/manifest.webmanifest`);
  assert.equal(manifestRes.status, 200);
  const manifest = (await manifestRes.json()) as { short_name?: string; display?: string };
  assert.equal(manifest.short_name, "Savdhan");
  assert.equal(manifest.display, "standalone");

  for (const asset of ["/assets/savdhan.jpeg", "/assets/family-hands.jpeg"]) {
    const res = await fetch(`${baseUrl}${asset}`);
    assert.equal(res.status, 200, asset);
    assert.match(res.headers.get("content-type") ?? "", /^image\/jpeg/);
  }

  const missing = await fetch(`${baseUrl}/does-not-exist`);
  assert.equal(missing.status, 404);
});

test("Simple mode: 3-question flow, RED verdict, and trusted contact localStorage persistence", async () => {
  await cdp.goto(`${baseUrl}/`);
  await cdp.eval(`localStorage.clear()`);
  await cdp.goto(`${baseUrl}/`);

  await cdp.click('[data-testid="start"]');
  await cdp.waitForSelector('[data-testid="question"]');
  assert.match(await cdp.eval<string>(`document.querySelector('[data-testid="progress-label"]')?.textContent ?? ""`), /Question 1 of 3/);

  await cdp.click('[data-testid="answer-yes"]');
  await cdp.waitUntil(() =>
    cdp.eval<boolean>(`(document.querySelector('[data-testid="progress-label"]')?.textContent ?? "").includes("Question 2 of 3")`),
  );
  await cdp.click('[data-testid="answer-yes"]');
  await cdp.waitUntil(() =>
    cdp.eval<boolean>(`(document.querySelector('[data-testid="progress-label"]')?.textContent ?? "").includes("Question 3 of 3")`),
  );
  await cdp.click('[data-testid="answer-no"]');

  await cdp.waitForSelector('[data-testid="verdict"][data-verdict="RED"]');
  const verdictText = await cdp.eval<string>(`document.querySelector('[data-testid="verdict"]')?.textContent ?? ""`);
  assert.match(verdictText, /You answered YES to 2 of 3 questions/);

  // Save a trusted contact and verify localStorage persistence across reload.
  await cdp.eval<void>(`Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.includes("Add a trusted person"))?.click()`);
  await cdp.fill('form[data-testid="contact-form"] input[autocomplete="name"]', "Priya");
  await cdp.fill('form[data-testid="contact-form"] input[type="tel"]', "9876543210");
  await cdp.click('form[data-testid="contact-form"] button[type="submit"]');

  await cdp.waitForSelector('[data-testid="call-trusted"]');
  const callHref = await cdp.eval<string>(`document.querySelector('[data-testid="call-trusted"]')?.getAttribute("href") ?? ""`);
  const waHref = await cdp.eval<string>(`document.querySelector('[data-testid="whatsapp-trusted"]')?.getAttribute("href") ?? ""`);
  assert.equal(callHref, "tel:+919876543210");
  assert.match(waHref, /^https:\/\/wa\.me\/919876543210\?text=/);

  const stored = await cdp.eval<string | null>(`localStorage.getItem("savdhan.trustedContact.v1")`);
  assert.ok(stored && stored.includes("Priya") && stored.includes("+919876543210"));

  await cdp.goto(`${baseUrl}/`);
  await cdp.waitForSelector('[data-testid="call-trusted"]');
});

test("Live Call Coach: simulated demo call reaches CRITICAL and Check a message highlights phrases", async () => {
  await cdp.goto(`${baseUrl}/call`);
  await cdp.click('[data-testid="demo-family-en"]');

  await cdp.waitForSelector('[data-testid="coach-card"][data-level="CRITICAL"]', 15_000);
  await cdp.waitForSelector('[data-testid="warning-signs"]');
  const signsText = await cdp.eval<string>(`document.querySelector('[data-testid="warning-signs"]')?.textContent ?? ""`);
  assert.match(signsText, /Asking for money, OTP or PIN/);

  await cdp.click('[data-testid="reset"]');
  await cdp.waitForSelector('[data-testid="coach-card"][data-level="WAITING"]');

  await cdp.click('[data-testid="tab-message"]');
  await cdp.fill('[data-testid="message-input"]', "Mummy accident ho gaya, abhi paise bhejo. Kisi ko mat batana.");
  await cdp.click('[data-testid="check-message"]');

  await cdp.waitForSelector('[data-testid="message-highlighted"] mark[data-stage="PAYMENT"]');
  const level = await cdp.eval<string>(`document.querySelector('#panel-message [data-testid="coach-card"]')?.getAttribute("data-level") ?? ""`);
  assert.equal(level, "CRITICAL");
});

test("Savdhan Code: creates family, generates rotating 6-digit code & QR, and runs verification practice", async () => {
  await cdp.goto(`${baseUrl}/family`);
  await cdp.eval(`localStorage.clear()`);
  await cdp.goto(`${baseUrl}/family`);

  await cdp.fill('[data-testid="family-name"]', "The Sharmas");
  await cdp.fill('[data-testid="my-name"]', "Papa");
  await cdp.click('[data-testid="create-family"]');

  await cdp.waitForSelector('[data-testid="show-my-code"]');
  await cdp.click('[data-testid="show-my-code"]');
  await cdp.waitUntil(() =>
    cdp.eval<boolean>(`/^\\d{6}$/.test((document.querySelector('[data-testid="my-code"]')?.textContent ?? "").replace(/\\s+/g, ""))`),
  );

  // Confirm family secret lives in localStorage and is never printed on the page.
  const rawStored = await cdp.eval<string>(`localStorage.getItem("savdhan.family.v1") ?? ""`);
  const parsed = JSON.parse(rawStored) as { secret: string };
  assert.ok(parsed.secret.length >= 40);
  const bodyText = await cdp.eval<string>(`document.body.innerText`);
  assert.ok(!bodyText.includes(parsed.secret), "Family secret must never appear in visible page text");

  // Generate pairing QR code in My family tab.
  await cdp.click('[data-testid="ftab-family"]');
  await cdp.click('[data-testid="show-qr"]');
  await cdp.waitForSelector('[data-testid="pairing-qr"]');
  const qrSrc = await cdp.eval<string>(`document.querySelector('[data-testid="pairing-qr"]')?.getAttribute("src") ?? ""`);
  assert.match(qrSrc, /^data:image\/png;base64,/);

  // Practise real vs scammer code via /family?verify=1 without a saved family.
  await cdp.eval(`localStorage.clear()`);
  await cdp.goto(`${baseUrl}/family?verify=1`);
  await cdp.click('[data-testid="practice-real"]');
  await cdp.waitForSelector('[data-testid="verify-result"][data-matched="true"]');

  await cdp.click('[data-testid="verify-again"]');
  await cdp.click('[data-testid="practice-scammer"]');
  await cdp.waitForSelector('[data-testid="verify-result"][data-matched="false"]');
});

test("Help page builds non-persisted incident summary and clears cleanly", async () => {
  await cdp.goto(`${baseUrl}/help`);
  await cdp.eval(`localStorage.clear()`);

  await cdp.fill('[data-testid="incident-amount"]', "50000");
  await cdp.fill('[data-testid="incident-paidTo"]', "fraudster@okbank");
  await cdp.fill('[data-testid="incident-reference"]', "UTR412345678901");
  await cdp.click('[data-testid="generate-summary"]');

  await cdp.waitForSelector('[data-testid="incident-summary"]');
  const summary = await cdp.eval<string>(`document.querySelector('[data-testid="incident-summary"]')?.value ?? ""`);
  assert.match(summary, /₹50,000/);
  assert.match(summary, /UTR412345678901/);

  await cdp.click('[data-testid="clear-incident"]');
  await cdp.waitUntil(() => cdp.eval<boolean>(`!document.querySelector('[data-testid="incident-summary"]')`));
  assert.equal(await cdp.eval<number>(`localStorage.length`), 0);
});

test("Responsive layout (390px & 1280px), 64px button targets, reduced motion, and zero runtime errors", async () => {
  for (const [width, height, mobile] of [
    [390, 844, true],
    [1280, 800, false],
  ] as const) {
    await cdp.setViewport(width, height, mobile);
    for (const route of ["/", "/call", "/family", "/help"]) {
      await cdp.goto(`${baseUrl}${route}`);
      const metrics = await cdp.eval<{ overflow: boolean; minBtnHeight: number }>(`(() => {
        const overflow = document.documentElement.scrollWidth > window.innerWidth;
        const btns = Array.from(document.querySelectorAll(".btn")).map((b) => b.getBoundingClientRect().height).filter((h) => h > 0);
        return { overflow, minBtnHeight: btns.length ? Math.min(...btns) : 64 };
      })()`);
      assert.equal(metrics.overflow, false, `Horizontal overflow at ${width}px on ${route}`);
      assert.ok(metrics.minBtnHeight >= 63.5, `Button height ${metrics.minBtnHeight} < 64px at ${width}px on ${route}`);
    }
  }

  // Verify keyboard ArrowRight tab navigation on /call.
  await cdp.goto(`${baseUrl}/call`);
  await cdp.waitForSelector('[data-testid="tab-listen"]');
  await cdp.eval<void>(`(() => {
    const tab = document.querySelector('[data-testid="tab-listen"]');
    tab?.focus();
    tab?.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
  })()`);
  await cdp.waitUntil(() =>
    cdp.eval<boolean>(`document.querySelector('[data-testid="tab-message"]')?.getAttribute("aria-selected") === "true"`),
  );
  const focusedId = await cdp.eval<string>(`document.activeElement?.id ?? ""`);
  assert.equal(focusedId, "tab-message");

  // Verify prefers-reduced-motion disables animations.
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await cdp.goto(`${baseUrl}/`);
  const animName = await cdp.eval<string>(
    `getComputedStyle(document.querySelector(".animate-rise") ?? document.body).animationName`,
  );
  assert.equal(animName, "none");

  assert.deepEqual(cdp.errors, []);
});
