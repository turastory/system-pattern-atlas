import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/hybrid-logical-clock/hlc_timestamps.sql?raw";

/**
 * hlc_timestamps.sql ran on CockroachDB v25.4 in Docker (research/verify/hybrid-logical-clock/run.sh),
 * one block per session, with run.mjs filling in the :t1 and :t2 placeholders. This test checks the
 * file's shape and that the recorded run executed exactly these statements.
 * cluster_logical_timestamp() and the DECIMAL form of AS OF SYSTEM TIME are documented at
 * https://docs.cockroachlabs.com/docs/v25.4/as-of-system-time (wall time in nanoseconds, then a
 * 10-digit logical counter).
 */
function blocks(text: string) {
  const out: { session: string; statements: string[] }[] = [];
  for (const line of text.split("\n")) {
    const header = /^--\s*\[(\w+)\]/.exec(line);
    if (header) out.push({ session: header[1]!, statements: [""] });
    else if (out.length > 0 && !line.trim().startsWith("--")) out.at(-1)!.statements[0] += line;
  }
  return out.map(({ session, statements }) => ({
    session,
    statements: statements[0]!
      .split(";")
      .map((statement) => statement.replace(/\s+/g, " ").trim())
      .filter(Boolean),
  }));
}

describe("hlc_timestamps.sql", () => {
  const parsed = blocks(sql);

  it("runs setup, then s2 and s1 interleaved", () => {
    expect(parsed.map((block) => block.session)).toEqual(["setup", "s2", "s1", "s2", "s1", "s1"]);
  });

  it("opens and closes both transactions", () => {
    const of = (session: string) => parsed.filter((block) => block.session === session);
    for (const session of ["s1", "s2"]) {
      const statements = of(session).flatMap((block) => block.statements);
      expect(statements.filter((statement) => statement === "BEGIN")).toHaveLength(1);
      expect(statements.filter((statement) => statement === "COMMIT")).toHaveLength(1);
    }
  });

  it("matches the statements of the recorded run", () => {
    const recorded = readFileSync(
      resolve(process.cwd(), "evidence/verify/hybrid-logical-clock/results.tsv"),
      "utf8",
    )
      .trim()
      .split("\n")
      .slice(1)
      .map((line) => line.split("\t"))
      .filter((cells) => cells[4] === "hlc-timestamps")
      .map((cells) => cells[7]!);
    const expected = parsed.flatMap((block) => block.statements);
    expect(recorded).toHaveLength(expected.length);
    recorded.forEach((statement, index) => {
      const pattern = expected[index]!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(
        /:t\d/g,
        "'\\d+\\.\\d{10}'",
      );
      expect(statement).toMatch(new RegExp(`^${pattern}$`));
    });
  });
});
