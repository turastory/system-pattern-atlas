import { describe, expect, it } from "vitest";

import {
  addAtomically,
  updateLocked,
  updateWithVersion,
  VersionConflictError,
  type SqlClient,
} from "@/snippets/lost-update/lostUpdate";

interface Row {
  value: number;
  version: number;
}

/**
 * One counter row and a client that understands the snippet's statements. `afterSelect` runs
 * right after each plain SELECT returns, so a test can slip in another writer's commit there.
 * The fake has no locks; FOR UPDATE is only logged.
 */
function fakeDb(afterSelect: (row: Row, count: number) => void = () => {}) {
  const row: Row = { value: 10, version: 3 };
  const log: string[] = [];
  let selects = 0;
  const client: SqlClient = {
    query: async <R>(text: string, values: readonly unknown[] = []) => {
      log.push(
        text.split(" ").slice(0, 2).join(" ") + (text.endsWith("FOR UPDATE") ? " FOR UPDATE" : ""),
      );
      const id = values[0];
      if (text.startsWith("SELECT")) {
        const result = id === 1 ? [{ ...row }] : [];
        if (!text.endsWith("FOR UPDATE")) afterSelect(row, (selects += 1));
        return { rows: result as R[], rowCount: result.length };
      }
      if (text.startsWith("UPDATE") && id === 1) {
        if (text.includes("value + $2")) {
          row.value += Number(values[1]);
          return { rows: [{ value: row.value }] as R[], rowCount: 1 };
        }
        if (text.includes("AND version = $3") && values[2] !== row.version)
          return { rows: [], rowCount: 0 };
        row.value = Number(values[1]);
        if (text.includes("version = version + 1")) row.version += 1;
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: text.startsWith("UPDATE") ? 0 : null };
    },
  };
  return { client, log, row };
}

/** Another writer that adds 5 and commits, the way a concurrent version-checked update would. */
const concurrentAdd = (row: Row) => {
  row.value += 5;
  row.version += 1;
};

describe("addAtomically", () => {
  it("lets the database add to the current value", async () => {
    const { client, row } = fakeDb();
    await expect(addAtomically(client, 1, 1)).resolves.toBe(11);
    expect(row.value).toBe(11);
  });

  it("fails when the row does not exist", async () => {
    const { client } = fakeDb();
    await expect(addAtomically(client, 2, 1)).rejects.toThrow("counter 2 not found");
  });
});

describe("updateLocked", () => {
  it("reads with FOR UPDATE at READ COMMITTED and writes inside one transaction", async () => {
    const { client, log, row } = fakeDb();
    await expect(updateLocked(client, 1, (value) => value * 2)).resolves.toBe(20);
    expect(row.value).toBe(20);
    expect(log).toEqual([
      "BEGIN ISOLATION",
      "SELECT value FOR UPDATE",
      "UPDATE counters",
      "COMMIT",
    ]);
  });

  it("rolls back when the change throws", async () => {
    const { client, log } = fakeDb();
    const boom = new Error("boom");
    await expect(
      updateLocked(client, 1, () => {
        throw boom;
      }),
    ).rejects.toBe(boom);
    expect(log.at(-1)).toBe("ROLLBACK");
  });
});

describe("updateWithVersion", () => {
  it("writes when nobody changed the row in between", async () => {
    const { client, row } = fakeDb();
    await expect(updateWithVersion(client, 1, (value) => value + 1)).resolves.toBe(11);
    expect(row).toEqual({ value: 11, version: 4 });
  });

  it("rereads and recomputes after a concurrent write instead of overwriting it", async () => {
    // The other writer commits between our first read and our write.
    const { client, log, row } = fakeDb((current, count) => {
      if (count === 1) concurrentAdd(current);
    });
    await expect(updateWithVersion(client, 1, (value) => value + 1)).resolves.toBe(16);
    // Both changes survive: 10 + 5 (theirs) + 1 (ours).
    expect(row).toEqual({ value: 16, version: 5 });
    expect(log).toEqual(["SELECT value,", "UPDATE counters", "SELECT value,", "UPDATE counters"]);
  });

  it("gives up with VersionConflictError when every attempt loses", async () => {
    const { client, row } = fakeDb(concurrentAdd);
    const error = await updateWithVersion(client, 1, (value) => value + 1, 3).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(VersionConflictError);
    expect(error).toMatchObject({ id: 1, attempts: 3 });
    // Only the other writer's three changes landed.
    expect(row).toEqual({ value: 25, version: 6 });
  });
});
