import { describe, expect, it } from "vitest";

import {
  BEGIN_REPORT,
  BEGIN_SERIALIZABLE,
  isSerializationFailure,
  runReport,
  runSerializable,
  type SqlClient,
} from "@/snippets/serializable-snapshot-isolation/serializable";

/** Records every statement and fails the ones `failOn` picks, the way node-postgres throws. */
function fakeClient(failOn: (text: string) => string | null = () => null) {
  const log: string[] = [];
  const client: SqlClient = {
    query: async <Row>(text: string) => {
      log.push(text);
      const code = failOn(text);
      if (code) throw Object.assign(new Error("could not serialize access"), { code });
      return { rows: [] as Row[] };
    },
  };
  return { client, log };
}

const noWait = { sleep: async () => {} };

describe("runSerializable", () => {
  it("runs the work again from BEGIN after 40001 at COMMIT", async () => {
    let commits = 0;
    const { client, log } = fakeClient((text) =>
      text === "COMMIT" && commits++ === 0 ? "40001" : null,
    );
    let attempts = 0;
    const result = await runSerializable(
      client,
      async (tx) => {
        attempts += 1;
        await tx.query("SELECT 1");
        return attempts;
      },
      noWait,
    );
    expect(result).toBe(2);
    expect(log).toEqual([
      BEGIN_SERIALIZABLE,
      "SELECT 1",
      "COMMIT",
      "ROLLBACK",
      BEGIN_SERIALIZABLE,
      "SELECT 1",
      "COMMIT",
    ]);
  });

  it("rethrows other errors at once and gives up after maxAttempts", async () => {
    const other = fakeClient((text) => (text === "SELECT 1" ? "23505" : null));
    await expect(
      runSerializable(other.client, (tx) => tx.query("SELECT 1"), noWait),
    ).rejects.toMatchObject({ code: "23505" });
    expect(other.log.filter((text) => text === BEGIN_SERIALIZABLE)).toHaveLength(1);

    const always = fakeClient((text) => (text === "COMMIT" ? "40001" : null));
    await expect(
      runSerializable(always.client, async () => 1, { maxAttempts: 3, ...noWait }),
    ).rejects.toMatchObject({ code: "40001" });
    expect(always.log.filter((text) => text === BEGIN_SERIALIZABLE)).toHaveLength(3);
  });

  it("treats only 40001 as a serialization failure", () => {
    expect(isSerializationFailure({ code: "40001" })).toBe(true);
    expect(isSerializationFailure({ code: "40P01" })).toBe(false);
    expect(isSerializationFailure(null)).toBe(false);
  });
});

describe("runReport", () => {
  it("reads in a SERIALIZABLE READ ONLY DEFERRABLE transaction without retrying", async () => {
    const { client, log } = fakeClient();
    await runReport(client, (tx) => tx.query("SELECT id, balance FROM accounts"));
    expect(log).toEqual([BEGIN_REPORT, "SELECT id, balance FROM accounts", "COMMIT"]);
    expect(BEGIN_REPORT).toBe("BEGIN ISOLATION LEVEL SERIALIZABLE READ ONLY DEFERRABLE");

    const failing = fakeClient((text) => (text.startsWith("SELECT") ? "57014" : null));
    await expect(runReport(failing.client, (tx) => tx.query("SELECT 1"))).rejects.toMatchObject({
      code: "57014",
    });
    expect(failing.log).toEqual([BEGIN_REPORT, "SELECT 1", "ROLLBACK"]);
  });
});
