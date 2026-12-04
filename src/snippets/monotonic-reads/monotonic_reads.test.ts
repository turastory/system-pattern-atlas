import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { lsnAtLeast, REPLAY_SQL } from "@/snippets/monotonic-reads/monotonicReads";
import sql from "@/snippets/monotonic-reads/monotonic_reads.sql?raw";

const statements = sql
  .split("\n")
  .filter((line) => !line.startsWith("--"))
  .join(" ")
  .split(";")
  .map((statement) => statement.replace(/\s+/g, " ").trim())
  .filter(Boolean);

/** Rows that research/verify/monotonic-reads/run.mjs recorded on postgres:17.12. */
function recorded(): Record<string, string>[] {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/monotonic-reads/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("monotonic reads SQL", () => {
  it("reads, then takes the replay position the TypeScript example takes", () => {
    expect(statements[1]).toBe(REPLAY_SQL);
    expect(statements[2]).toBe("SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn AS reached_floor");
  });

  it("matches the recorded run: its read, and floors that only rise", () => {
    const rows = recorded();
    expect(rows.some((row) => row.statement === statements[0])).toBe(true);
    const floors = rows
      .filter((row) => row.case === "lsn-floor-failover" && row.session === "reader")
      .map((row) => /floor=(\S+)/.exec(row.note ?? "")?.[1] ?? "");
    expect(floors).toHaveLength(8);
    floors.forEach((floor, index) => {
      if (index > 0) expect(lsnAtLeast(floor, floors[index - 1]!)).toBe(true);
    });
  });
});
