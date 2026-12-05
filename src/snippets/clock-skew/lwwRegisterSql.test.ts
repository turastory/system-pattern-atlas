import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/clock-skew/lww_register.sql?raw";

/**
 * research/verify/clock-skew/run.sh runs lww_register.sql with psql on postgres:17 from two
 * writer containers whose clocks libfaketime moves (writer b 5 s behind in the skewed round).
 * INSERT ... ON CONFLICT ... DO UPDATE ... WHERE is documented at
 * https://www.postgresql.org/docs/17/sql-insert.html: rows for which the WHERE is false are not
 * updated (the command tag counts only inserted or updated rows).
 */
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/clock-skew/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t"));
const row = (experiment: string, step: string, actor?: string) =>
  results.find(
    (cells) => cells[1] === experiment && cells[2] === step && (!actor || cells[3] === actor),
  );

describe("lww_register.sql", () => {
  it("updates only when the incoming stamp is newer", () => {
    expect(sql).toContain("ON CONFLICT (key) DO UPDATE");
    expect(sql).toMatch(
      /WHERE \(EXCLUDED\.written_at_ms, EXCLUDED\.writer\) > \(r\.written_at_ms, r\.writer\)/,
    );
    for (const name of [":'key'", ":'value'", ":ts", ":'writer'"]) expect(sql).toContain(name);
  });

  it("dropped writer b's later write in the recorded skewed round", () => {
    expect(row("lww", "skewed:write", "a")?.[6]).toBe("INSERT 0 1");
    expect(row("lww", "skewed:write", "b")?.[4]).toBe("-5");
    expect(row("lww", "skewed:write", "b")?.[6]).toBe("INSERT 0 0");
    expect(row("lww", "skewed:stored")?.[6]).toMatch(/^from-a a \d+$/);
  });

  it("kept writer b's write when both clocks agreed", () => {
    expect(row("lww", "control:write", "b")?.[6]).toBe("INSERT 0 1");
    expect(row("lww", "control:stored")?.[6]).toMatch(/^from-b b \d+$/);
  });
});
