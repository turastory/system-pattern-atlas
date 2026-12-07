import { describe, expect, it } from "vitest";

import { changeCells } from "@/entities/pattern/catalog/anti-corruption-layer/simulation";
import { cellTone, litCount } from "@/entities/pattern/catalog/anti-corruption-layer/stage";

describe("anti-corruption-layer stage", () => {
  it("lights no cell before the change and every cell by the end", () => {
    expect(litCount(5, 0.1)).toBe(0);
    expect(litCount(5, 0.15)).toBe(1);
    expect(litCount(5, 0.8)).toBe(5);
    expect(litCount(5, 1)).toBe(5);
  });

  it("turns broken files red and untouched ones green once lit", () => {
    const [invoice, refund] = changeCells("statusRename", "direct");
    expect(invoice && cellTone(invoice, true)).toBe("probe");
    expect(refund && cellTone(refund, true)).toBe("fail");
    expect(refund && cellTone(refund, false)).toBeUndefined();
  });
});
