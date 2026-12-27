import { describe, expect, it } from "vitest";
import type { InteractionEvent, InteractionSource } from "../src/core/types";
import { ActionDispatcher } from "../src/fusion/dispatcher";

function setup() {
  let clock = 0;
  const ran: string[] = [];
  const d = new ActionDispatcher((a) => ran.push(a), undefined, () => clock);
  const ev = (source: InteractionSource, action: string, confidence = 0.95): InteractionEvent => ({ id: String(Math.random()), source, action, confidence, timestamp: clock });
  return { d, ran, ev, tick: (ms: number) => (clock += ms) };
}

describe("ActionDispatcher", () => {
  it("executes a valid event", () => {
    const { d, ran, ev } = setup();
    expect(d.dispatch(ev("blink", "click")).status).toBe("executed");
    expect(ran).toEqual(["click"]);
  });

  it("rejects low confidence", () => {
    const { d, ran, ev } = setup();
    expect(d.dispatch(ev("hand", "click", 0.3))).toMatchObject({ status: "rejected", reason: "low-confidence" });
    expect(ran).toEqual([]);
  });

  it("applies cooldown", () => {
    const { d, ev, tick } = setup();
    d.dispatch(ev("face", "back"));
    tick(100);
    expect(d.dispatch(ev("face", "back"))).toMatchObject({ reason: "cooldown" });
    tick(700);
    expect(d.dispatch(ev("face", "back")).status).toBe("executed");
  });

  it("prevents simultaneous conflicting actions (priority wins)", () => {
    const { d, ran, ev, tick } = setup();
    d.dispatch(ev("voice", "scroll-down"));
    tick(50);
    expect(d.dispatch(ev("face", "scroll-up"))).toMatchObject({ reason: "conflict" });
    expect(ran).toEqual(["scroll-down"]);
  });

  it("lets a higher-priority source override a lower one", () => {
    const { d, ran, ev, tick } = setup();
    d.dispatch(ev("face", "scroll-up"));
    tick(50);
    expect(d.dispatch(ev("voice", "scroll-down")).status).toBe("executed");
    expect(ran).toEqual(["scroll-up", "scroll-down"]);
  });

  it("runs the same action from two sources only once", () => {
    const { d, ran, ev, tick } = setup();
    d.dispatch(ev("blink", "click"));
    tick(30);
    d.dispatch(ev("hand", "click"));
    expect(ran).toEqual(["click"]);
  });

  it("requires confirmation for dangerous actions", () => {
    const { d, ran, ev } = setup();
    const e = ev("blink", "sos");
    expect(d.dispatch(e).status).toBe("needs-confirmation");
    expect(ran).toEqual([]);
    d.confirm(e);
    expect(ran).toEqual(["sos"]);
  });

  it("rest mode blocks everything except resume and stop", () => {
    const { d, ran, ev, tick } = setup();
    d.dispatch(ev("hand", "pause-tracking"));
    tick(1000);
    expect(d.dispatch(ev("blink", "click"))).toMatchObject({ reason: "paused" });
    expect(d.dispatch(ev("voice", "stop")).status).toBe("executed");
    tick(1000);
    expect(d.dispatch(ev("voice", "resume-tracking")).status).toBe("executed");
    tick(1000);
    expect(d.dispatch(ev("blink", "click")).status).toBe("executed");
    expect(ran).toEqual(["pause-tracking", "stop", "resume-tracking", "click"]);
  });

  it("emergency stop bypasses cooldown, pause and confidence", () => {
    const { d, ran, ev } = setup();
    d.paused = true;
    expect(d.dispatch(ev("face", "stop", 0.1)).status).toBe("executed");
    expect(d.dispatch(ev("face", "stop", 0.1)).status).toBe("executed");
    expect(ran).toEqual(["stop", "stop"]);
  });

  it("respects disabled sources", () => {
    const { d, ev } = setup();
    d.cfg = { ...d.cfg, enabledSources: { ...d.cfg.enabledSources, face: false } };
    expect(d.dispatch(ev("face", "back"))).toMatchObject({ reason: "source-disabled" });
  });

  it("logs without sensitive data", () => {
    const { d, ev } = setup();
    const e = { ...ev("voice", "search"), metadata: { phrase: "search", query: "my bank password", gesture: undefined } };
    d.dispatch(e);
    const entry = d.getLog()[0]!;
    expect(JSON.stringify(entry)).not.toContain("password");
    expect(entry.via).toBe("voice command");
  });
});
