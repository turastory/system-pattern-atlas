import { describe, expect, it } from "vitest";

import {
  lsnAtLeast,
  MonotonicReader,
  parseLsn,
  REPLAY_SQL,
  type Db,
} from "@/snippets/monotonic-reads/monotonicReads";

/** A replica whose replay position follows `positions`, one per REPLAY_SQL call. */
function replica(value: number, positions: string[], down = false): Db {
  return {
    query: async (text) => {
      if (down) throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
      if (text === REPLAY_SQL)
        return { rows: [{ lsn: positions.length > 1 ? positions.shift() : positions[0] }] };
      return { rows: [{ v: value }] };
    },
  };
}

const options = { waitMs: 200, pollMs: 50, sleep: async () => {} };

describe("monotonic reads", () => {
  it("compares WAL positions as two hexadecimal halves", () => {
    expect(parseLsn("16/B374D848")).toBe((0x16n << 32n) | 0xb374d848n);
    expect(lsnAtLeast("1/0", "0/FFFFFFFF")).toBe(true);
    expect(lsnAtLeast("0/402F608", "0/402F678")).toBe(false);
    expect(() => parseLsn("bogus")).toThrow();
  });

  it("raises the floor to the position of the replica it read", async () => {
    const reader = new MonotonicReader([{ name: "r1", db: replica(4, ["0/402F758"]) }], options);
    expect(reader.floor).toBeNull();
    const result = await reader.read("SELECT v");
    expect(result).toMatchObject({ replica: "r1", rows: [{ v: 4 }], behind: 0, skipped: [] });
    expect(reader.floor).toBe("0/402F758");
  });

  it("skips a dead replica and waits on the next until it reaches the floor", async () => {
    const r1 = { name: "r1", db: replica(4, ["0/402F758"]) };
    const reader = new MonotonicReader(
      [r1, { name: "r2", db: replica(4, ["0/402F600", "0/402F700", "0/402F7A0"]) }],
      options,
    );
    await reader.read("SELECT v");
    const dead = new MonotonicReader(
      [
        { name: "r1", db: replica(0, [], true) },
        { name: "r2", db: replica(4, ["0/402F600", "0/402F700", "0/402F7A0"]) },
      ],
      options,
    );
    dead.floor = reader.floor;
    const result = await dead.read("SELECT v");
    expect(result).toMatchObject({ replica: "r2", behind: 2, skipped: ["r1"] });
    expect(dead.floor).toBe("0/402F7A0");
  });

  it("moves on when a replica stays behind, and fails when none reaches the floor", async () => {
    const reader = new MonotonicReader(
      [
        { name: "r2", db: replica(1, ["0/100"]) },
        { name: "r3", db: replica(5, ["0/900"]) },
      ],
      options,
    );
    reader.floor = "0/500";
    await expect(reader.read("SELECT v")).resolves.toMatchObject({
      replica: "r3",
      skipped: ["r2"],
    });
    const stuck = new MonotonicReader([{ name: "r2", db: replica(1, ["0/100"]) }], options);
    stuck.floor = "0/500";
    await expect(stuck.read("SELECT v")).rejects.toThrow("no replica has reached 0/500");
  });
});
