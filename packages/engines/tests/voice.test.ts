import { describe, expect, it } from "vitest";
import { decide, matchIntent } from "../src/voice/commands";
import { VoiceEngine } from "../src/voice/voice-engine";
import type { SpeechProvider } from "../src/voice/providers";

describe("matchIntent", () => {
  const cases: [string, string][] = [
    ["scroll down", "scroll-down"],
    ["Scroll down please", "scroll-down"],
    ["नीचे", "scroll-down"],
    ["neeche karo", "scroll-down"],
    ["ऊपर करो", "scroll-up"],
    ["go back", "back"],
    ["वापस जाओ", "back"],
    ["open dashboard", "dashboard"],
    ["डैशबोर्ड खोलो", "dashboard"],
    ["रुको", "stop"],
    ["stop", "stop"],
    ["click", "click"],
    ["इसे खोलो", "click"],
    ["keyboard kholo", "open-keyboard"],
    ["पढ़कर सुनाओ", "read-page"],
    ["haan", "yes"],
    ["नहीं", "no"],
  ];
  for (const [text, intent] of cases) {
    it(`"${text}" → ${intent}`, () => expect(matchIntent(text)?.intent).toBe(intent));
  }

  it("extracts search queries in both word orders", () => {
    expect(matchIntent("search weather in delhi")).toMatchObject({ intent: "search", query: "weather in delhi" });
    expect(matchIntent("मौसम खोजो")).toMatchObject({ intent: "search", query: "मौसम" });
  });

  it("returns nothing for unrelated speech", () => {
    expect(decide(matchIntent("the cat sat on the mat"))).toBe("ignore");
  });

  it("asks for confirmation on fuzzy matches and sensitive intents", () => {
    expect(decide(matchIntent("scrol dwn"))).toBe("confirm");
    expect(decide(matchIntent("emergency"))).toBe("confirm");
  });

  it("asks when the recogniser itself is unsure", () => {
    expect(decide(matchIntent("scroll down", 0.6))).toBe("confirm");
  });

  it("always executes stop", () => {
    expect(decide(matchIntent("stop", 0.6))).toBe("execute");
  });
});

class FakeProvider implements SpeechProvider {
  id = "fake"; name = "Fake"; processing = "offline" as const;
  isSupported() { return true; }
  async start() {}
  stop() {}
  onResult() {}
  onError() {}
  onState() {}
}

describe("VoiceEngine confirmation flow", () => {
  it("executes after yes, cancels after no", async () => {
    const e = new VoiceEngine();
    await e.init({ provider: new FakeProvider(), lang: "en-IN" });
    await e.start();
    const fired: string[] = [];
    e.onEvent((ev) => fired.push(ev.action));
    e.handleText("scroll down");
    expect(fired).toEqual(["scroll-down"]);
    e.handleText("scrol dwn");
    expect(fired).toEqual(["scroll-down"]);
    e.handleText("haan");
    expect(fired).toEqual(["scroll-down", "scroll-down"]);
    e.handleText("emergency");
    e.handleText("नहीं");
    expect(fired).toEqual(["scroll-down", "scroll-down"]);
  });
});
