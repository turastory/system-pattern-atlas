import { describe, expect, it } from "vitest";

import { arrived, stepTone } from "@/entities/pattern/catalog/state/stage";

describe("state stage", () => {
  it("brings no event before the first and every event by the end", () => {
    expect(arrived(3, 0.05)).toBe(0);
    expect(arrived(3, 0.1)).toBe(1);
    expect(arrived(3, 0.8)).toBe(3);
  });

  it("colours rule breaks red and rejections blue", () => {
    expect(stepTone({ accepted: true, broke: "ship after cancel" })).toBe("fail");
    expect(stepTone({ accepted: false })).toBe("probe");
    expect(stepTone({ accepted: true })).toBe("on");
  });
});
