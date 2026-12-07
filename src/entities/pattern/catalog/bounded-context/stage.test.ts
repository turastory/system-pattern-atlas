import { describe, expect, it } from "vitest";

import { fileCells } from "@/entities/pattern/catalog/bounded-context/simulation";
import { cellTone, litCount } from "@/entities/pattern/catalog/bounded-context/stage";

describe("bounded-context stage", () => {
  it("lights no cell before the change and every cell by the end", () => {
    expect(litCount(6, 0.1)).toBe(0);
    expect(litCount(6, 0.15)).toBe(1);
    expect(litCount(6, 0.8)).toBe(6);
    expect(litCount(6, 1)).toBe(6);
  });

  it("turns broken files red and untouched ones blue once lit", () => {
    const [invoice, credit] = fileCells("addresses", "shared");
    expect(invoice && cellTone(invoice, true)).toBe("fail");
    expect(credit && cellTone(credit, true)).toBe("probe");
    expect(invoice && cellTone(invoice, false)).toBeUndefined();
  });
});
