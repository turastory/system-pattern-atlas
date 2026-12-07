import { describe, expect, it } from "vitest";

import { litCount } from "@/entities/pattern/catalog/singleton/stage";

describe("singleton stage", () => {
  it("lights no mark before the event and every mark by the end", () => {
    expect(litCount(20, 0.1)).toBe(0);
    expect(litCount(20, 0.15)).toBe(1);
    expect(litCount(20, 0.8)).toBe(20);
  });
});
