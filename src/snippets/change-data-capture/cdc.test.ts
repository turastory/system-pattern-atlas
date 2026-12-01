import { describe, expect, it } from "vitest";

import {
  comparePosition,
  Replica,
  type ChangeEvent,
  type ChangeRecord,
  type ProductRow,
} from "@/snippets/change-data-capture/cdc";

const at = (pos: number, row = 0, file = "mysql-bin.000003") => ({ file, pos, row });

function change(
  op: ChangeEvent["op"],
  id: number,
  pos: number,
  after: Omit<ProductRow, "id"> | null,
): ChangeRecord {
  return {
    key: { id },
    value: {
      op,
      before: null,
      after: after && { id, ...after },
      source: at(pos),
      ts_ms: 0,
    },
  };
}

describe("comparePosition", () => {
  it("orders by file, then position, then row", () => {
    expect(comparePosition(at(900, 0, "mysql-bin.000003"), at(4, 0, "mysql-bin.000004"))).toBe(-1);
    expect(comparePosition(at(1000), at(1100))).toBeLessThan(0);
    expect(comparePosition(at(1000, 2), at(1000, 1))).toBeGreaterThan(0);
    expect(comparePosition(at(1000, 1), at(1000, 1))).toBe(0);
  });
});

describe("Replica", () => {
  it("builds the table from a snapshot and the stream", () => {
    const replica = new Replica();
    replica.apply(change("r", 1, 900, { name: "pen", price: 10 }));
    replica.apply(change("r", 2, 900, { name: "cup", price: 20 }));
    expect(replica.apply(change("u", 1, 1000, { name: "pen", price: 12 }))).toBe("upserted");
    expect(replica.apply(change("c", 4, 1100, { name: "desk", price: 40 }))).toBe("upserted");
    expect(replica.all()).toEqual([
      { id: 1, name: "pen", price: 12 },
      { id: 2, name: "cup", price: 20 },
      { id: 4, name: "desk", price: 40 },
    ]);
  });

  it("skips events the connector sends again after a restart", () => {
    const replica = new Replica();
    const update = change("u", 1, 1000, { name: "pen", price: 12 });
    replica.apply(update);
    replica.apply(change("u", 1, 1400, { name: "pen", price: 15 }));
    expect(replica.apply(update)).toBe("duplicate");
    expect(replica.get(1)?.price).toBe(15);
  });

  it("applies a streamed event at the snapshot's own position", () => {
    const replica = new Replica();
    replica.apply(change("r", 1, 900, { name: "pen", price: 10 }));
    expect(replica.apply(change("u", 1, 900, { name: "pen", price: 11 }))).toBe("upserted");
    expect(replica.apply(change("r", 1, 900, { name: "pen", price: 10 }))).toBe("duplicate");
  });

  it("deletes, ignores the tombstone, and doesn't let a replayed update revive the row", () => {
    const replica = new Replica();
    const update = change("u", 3, 1000, { name: "lamp", price: 31 });
    replica.apply(update);
    expect(replica.apply(change("d", 3, 1200, null))).toBe("deleted");
    expect(replica.apply({ key: { id: 3 }, value: null })).toBe("tombstone");
    expect(replica.apply(update)).toBe("duplicate");
    expect(replica.get(3)).toBeUndefined();
  });
});
