import { describe, expect, it } from "vitest";

import { canStopOld, idle, liveColor, switchTo } from "@/snippets/blue-green/bluegreen";
import conf from "@/snippets/blue-green/nginx.conf?raw";

describe("blue-green switch", () => {
  it("reads the live environment from nginx.conf", () => {
    expect(liveColor(conf)).toBe("blue");
    expect(idle("blue")).toBe("green");
  });

  it("switches to green and back by changing one line", () => {
    const green = switchTo(conf, "green");
    expect(liveColor(green)).toBe("green");
    const changed = green.split("\n").filter((line, i) => line !== conf.split("\n")[i]);
    expect(changed).toEqual(["    default green;"]);
    expect(switchTo(green, "blue")).toBe(conf);
  });

  it("refuses a config without the switch", () => {
    expect(() => switchTo("http { }", "green")).toThrow(/map/);
  });

  it("stops the old environment only after it drained or timed out", () => {
    expect(canStopOld({ inFlight: 3, msSinceSwitch: 200, drainMs: 30_000 })).toBe(false);
    expect(canStopOld({ inFlight: 0, msSinceSwitch: 200, drainMs: 30_000 })).toBe(true);
    expect(canStopOld({ inFlight: 3, msSinceSwitch: 30_000, drainMs: 30_000 })).toBe(true);
  });
});
