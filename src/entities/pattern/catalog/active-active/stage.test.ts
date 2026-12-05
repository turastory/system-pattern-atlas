import { describe, expect, it } from "vitest";

import { msLabel, percent, utilTone } from "@/entities/pattern/catalog/active-active/stage";

describe("active-active stage helpers", () => {
  it("colours a down side red and a nearly full one amber", () => {
    expect(utilTone(0.3, false)).toBe("on");
    expect(utilTone(0.95, false)).toBe("block");
    expect(utilTone(0, true)).toBe("fail");
  });

  it("formats shares and latencies", () => {
    expect(percent(0.604)).toBe("60%");
    expect(msLabel(11.84)).toBe("12ms");
    expect(msLabel(null)).toBe("-");
  });
});
