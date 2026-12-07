import { describe, expect, it } from "vitest";

import { serviceCells } from "@/entities/pattern/catalog/factory-method/simulation";
import { barWidth, cellTone, litCount } from "@/entities/pattern/catalog/factory-method/stage";

describe("factory-method stage", () => {
  it("lights no cell before the change and every cell by the end", () => {
    expect(litCount(5, 0.1)).toBe(0);
    expect(litCount(5, 0.15)).toBe(1);
    expect(litCount(5, 0.8)).toBe(5);
  });

  it("turns changed files red and untouched ones green once lit", () => {
    const [direct] = serviceCells("direct", "field");
    const [factory] = serviceCells("factory", "field");
    expect(direct && cellTone(direct, true)).toBe("fail");
    expect(factory && cellTone(factory, true)).toBe("probe");
    expect(direct && cellTone(direct, false)).toBeUndefined();
  });

  it("grows bars to their share of the slowest one", () => {
    expect(barWidth(1, 2, 100, 0.1)).toBe(0);
    expect(barWidth(1, 2, 100, 1)).toBe(50);
  });
});
