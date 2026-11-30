import { describe, expect, it } from "vitest";

import {
  goOffCall,
  inSerializableTransaction,
  isRetryable,
  type SqlClient,
} from "@/snippets/write-skew/writeSkew";

/** Records every statement and fails the ones `failOn` picks, the way node-postgres throws. */
function fakeClient(failOn: (text: string, index: number) => string | null, onCall = 2) {
  const log: string[] = [];
  const client: SqlClient = {
    query: async <Row>(text: string) => {
      const index = log.length;
      log.push(text.split(" ").slice(0, 2).join(" "));
      const code = failOn(text, index);
      if (code) throw Object.assign(new Error("could not serialize access"), { code });
      return { rows: (text.startsWith("SELECT") ? [{ on_call: onCall }] : []) as Row[] };
    },
  };
  return { client, log };
}

const noWait = { sleep: async () => {} };

describe("inSerializableTransaction", () => {
  it("retries the whole transaction after 40001 at COMMIT", async () => {
    let commits = 0;
    const { client, log } = fakeClient((text) =>
      text === "COMMIT" && commits++ === 0 ? "40001" : null,
    );
    await expect(goOffCall(client, "Alice", 1234)).resolves.toBe(true);
    expect(log).toEqual([
      "BEGIN ISOLATION",
      "SELECT count(*)::int",
      "UPDATE doctors",
      "COMMIT",
      "ROLLBACK",
      // The retry reads again: the old read is what SSI rejected.
      "BEGIN ISOLATION",
      "SELECT count(*)::int",
      "UPDATE doctors",
      "COMMIT",
    ]);
  });

  it("does not leave when the read sees fewer than two on call", async () => {
    const { client, log } = fakeClient(() => null, 1);
    await expect(goOffCall(client, "Bob", 1234)).resolves.toBe(false);
    expect(log).not.toContain("UPDATE doctors");
  });

  it("rethrows other errors without retrying", async () => {
    const { client, log } = fakeClient((text) => (text.startsWith("UPDATE") ? "23505" : null));
    await expect(goOffCall(client, "Alice", 1234)).rejects.toMatchObject({ code: "23505" });
    expect(log.filter((entry) => entry === "BEGIN ISOLATION")).toHaveLength(1);
  });

  it("gives up after maxAttempts", async () => {
    const { client, log } = fakeClient((text) => (text === "COMMIT" ? "40001" : null));
    await expect(
      inSerializableTransaction(client, async () => 1, { maxAttempts: 3, ...noWait }),
    ).rejects.toMatchObject({ code: "40001" });
    expect(log.filter((entry) => entry === "BEGIN ISOLATION")).toHaveLength(3);
  });

  it("treats 40001 and 40P01 as retryable", () => {
    expect(isRetryable({ code: "40001" })).toBe(true);
    expect(isRetryable({ code: "40P01" })).toBe(true);
    expect(isRetryable({ code: "23505" })).toBe(false);
    expect(isRetryable(null)).toBe(false);
  });
});
