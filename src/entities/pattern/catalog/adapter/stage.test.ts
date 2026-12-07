import { describe, expect, it } from "vitest";

import { swapCells } from "@/entities/pattern/catalog/adapter/simulation";
import { barWidth, cellTone, litCount } from "@/entities/pattern/catalog/adapter/stage";

describe("adapter stage", () => {
  it("lights no cell before the swap and every cell by the end", () => {
    expect(litCount(5, 0.1)).toBe(0);
    expect(litCount(5, 0.15)).toBe(1);
    expect(litCount(5, 0.8)).toBe(5);
  });

  it("turns changed files red and untouched ones green once lit", () => {
    const [order] = swapCells("direct");
    const [adaptedOrder] = swapCells("adapted");
    expect(order && cellTone(order, true)).toBe("fail");
    expect(adaptedOrder && cellTone(adaptedOrder, true)).toBe("probe");
    expect(order && cellTone(order, false)).toBeUndefined();
  });

  it("grows bars to their share of the slower one", () => {
    expect(barWidth(1, 2, 100, 0.1)).toBe(0);
    expect(barWidth(1, 2, 100, 1)).toBe(50);
  });
});
