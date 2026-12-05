import { describe, expect, it } from "vitest";

import {
  CellMap,
  fnv1a,
  moduloCell,
  movedKeys,
} from "@/snippets/cell-based-architecture/cellRouter";

const tenants = (n: number) =>
  Array.from({ length: n }, (_, i) => `t${String(i + 1).padStart(2, "0")}`);

describe("cell router mappings", () => {
  it("hashes with 32-bit FNV-1a", () => {
    expect(fnv1a("")).toBe(0x811c9dc5);
    expect(fnv1a("a")).toBe(0xe40c292c);
  });

  it("maps a key to the same cell every time by modulo", () => {
    for (const key of tenants(12)) {
      expect(moduloCell(key, 3)).toBe(moduloCell(key, 3));
      expect(moduloCell(key, 3)).toBeLessThan(3);
    }
  });

  it("moves most keys by modulo when a cell joins", () => {
    const moved = movedKeys(
      tenants(12),
      (k) => moduloCell(k, 3),
      (k) => moduloCell(k, 4),
    );
    expect(moved).toHaveLength(11);
  });

  it("keeps every key of a mapping table and fills the new cell first", () => {
    const map = new CellMap(["cell-1", "cell-2"], { t01: "cell-1", t02: "cell-2" });
    map.addCell("cell-3");
    expect(map.place("t03")).toBe("cell-3");
    expect(map.place("t01")).toBe("cell-1");
    expect(map.cellOf("t99")).toBeUndefined();
    expect(map.keysIn("cell-3")).toEqual(["t03"]);
  });

  it("rejects assignments to unknown cells", () => {
    expect(() => new CellMap(["cell-1"], { t01: "cell-9" })).toThrow();
  });
});
