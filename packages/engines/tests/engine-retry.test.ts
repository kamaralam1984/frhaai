import { describe, expect, it } from "vitest";
import { BaseEngine } from "../src/core/base-engine";

class Flaky extends BaseEngine<{ n: number }> {
  constructor() {
    super("camera");
  }
  failNext = true;
  protected async onInit() {}
  protected async onStart() {
    if (this.failNext) {
      this.failNext = false;
      throw new Error("camera timed out");
    }
  }
  protected async onStop() {}
}

describe("BaseEngine retry after error", () => {
  it("can start again after a failed start", async () => {
    const e = new Flaky();
    await e.init({ n: 1 });
    await expect(e.start()).rejects.toThrow("camera timed out");
    expect(e.getStatus().state).toBe("error");
    await e.start();
    expect(e.getStatus().state).toBe("running");
  });
});
