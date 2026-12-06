// Read-aloud speech synthesis wrapper. Run with: npm test

import { test } from "node:test";
import assert from "node:assert/strict";
import { canSpeak, speak, stopSpeaking } from "./speech.ts";

type GlobalWithSpeech = { window?: unknown; SpeechSynthesisUtterance?: unknown };

function withMockWindow(mockWindow: unknown, fn: () => void) {
  const g = globalThis as GlobalWithSpeech;
  const hadWindow = "window" in g;
  const hadUtterance = "SpeechSynthesisUtterance" in g;
  const prevWindow = g.window;
  const prevUtterance = g.SpeechSynthesisUtterance;
  if (mockWindow === undefined) {
    delete g.window;
    delete g.SpeechSynthesisUtterance;
  } else {
    g.window = mockWindow;
    g.SpeechSynthesisUtterance = (mockWindow as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
  }
  try {
    fn();
  } finally {
    if (hadWindow) g.window = prevWindow;
    else delete g.window;
    if (hadUtterance) g.SpeechSynthesisUtterance = prevUtterance;
    else delete g.SpeechSynthesisUtterance;
  }
}

test("canSpeak is false on the server or when speechSynthesis is absent", () => {
  withMockWindow(undefined, () => {
    assert.equal(canSpeak(), false);
    assert.doesNotThrow(() => speak("hello"));
    assert.doesNotThrow(() => stopSpeaking());
  });
  withMockWindow({}, () => {
    assert.equal(canSpeak(), false);
  });
});

test("speak cancels prior speech, picks en-IN voice when available, and sets rate", () => {
  const calls: string[] = [];
  const spoken: FakeUtterance[] = [];

  class FakeUtterance {
    text: string;
    voice: unknown;
    lang = "";
    rate = 1;
    constructor(text: string) {
      this.text = text;
    }
  }

  const fakeWindow = {
    SpeechSynthesisUtterance: FakeUtterance,
    speechSynthesis: {
      cancel: () => calls.push("cancel"),
      getVoices: () => [{ lang: "en_US" }, { lang: "en_IN" }],
      speak: (u: FakeUtterance) => {
        calls.push("speak");
        spoken.push(u);
      },
    },
  };

  withMockWindow(fakeWindow, () => {
    assert.equal(canSpeak(), true);
    speak("Check their Savdhan code");
    assert.deepEqual(calls, ["cancel", "speak"]);
    assert.equal(spoken.length, 1);
    assert.equal(spoken[0].text, "Check their Savdhan code");
    assert.equal(spoken[0].lang, "en-IN");
    assert.equal(spoken[0].rate, 0.9);
    assert.deepEqual(spoken[0].voice, { lang: "en_IN" });

    stopSpeaking();
    assert.deepEqual(calls, ["cancel", "speak", "cancel"]);
  });
});

test("speak and stopSpeaking swallow browser errors safely", () => {
  class FakeUtterance {
    text: string;
    constructor(text: string) {
      this.text = text;
    }
  }
  const brokenWindow = {
    SpeechSynthesisUtterance: FakeUtterance,
    speechSynthesis: {
      cancel: () => {
        throw new Error("synth failure");
      },
      getVoices: () => [],
      speak: () => {
        throw new Error("synth failure");
      },
    },
  };
  withMockWindow(brokenWindow, () => {
    assert.doesNotThrow(() => speak("test"));
    assert.doesNotThrow(() => stopSpeaking());
  });
});
