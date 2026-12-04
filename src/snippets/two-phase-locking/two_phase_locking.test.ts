import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/two-phase-locking/two_phase_locking.sql?raw";

/*
 * The statements in this file are the ones research/verify/two-phase-locking/run.mjs ran on
 * mysql:8.4.13 (scenario read-blocks-write). This test checks each section against the recorded
 * results, so the example can't drift from what was run.
 */

/** Statements after a `-- name:` comment, keyed by name. */
function sections(text: string): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  let name = "";
  let statement = "";
  for (const line of text.split("\n")) {
    const header = /^-- ([a-z0-9]+):/.exec(line);
    if (header?.[1]) {
      name = header[1];
      result[name] = [];
    } else if (name && line.trim() && !line.startsWith("--")) {
      statement += `${line.trim()} `;
      if (line.trim().endsWith(";")) {
        result[name]?.push(statement.trim().replace(/;$/, ""));
        statement = "";
      }
    }
  }
  return result;
}

const RESULTS = resolve(process.cwd(), "evidence/verify/two-phase-locking/results.tsv");

function recorded(scenario: string) {
  const [header = [], ...lines] = readFileSync(RESULTS, "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  const column = (name: string) => header.indexOf(name);
  return lines
    .filter((cells) => cells[column("run_id")] === `mysql/${scenario}`)
    .map((cells) => ({
      key: cells[column("key")] ?? "",
      statement: cells[column("statement")] ?? "",
      value: cells[column("value")] ?? "",
    }));
}

const named = sections(sql);
const steps = recorded("read-blocks-write");
const step = (key: string) => steps.find((candidate) => candidate.key === key);

describe("two_phase_locking.sql", () => {
  it("has the setup, both sessions, the lock query and the commit", () => {
    expect(Object.keys(named)).toEqual(["setup", "session1", "session2", "locks", "commit"]);
  });

  it("is the setup and T1's read that were run", () => {
    expect(named.setup?.join("; ")).toBe(step("setup")?.statement);
    expect(named.session1?.join("; ")).toBe(step("read")?.statement);
  });

  it("is T2's UPDATE that waited for T1's COMMIT", () => {
    expect(step("update-running")?.statement.startsWith(named.session2?.[0] ?? "-")).toBe(true);
    expect(step("update-running")?.value).toBe("true");
    expect(named.commit).toEqual([step("commit")?.statement]);
  });

  it("is the lock query that showed T1's S lock and T2's waiting X lock", () => {
    const locks = step("locks-while-waiting");
    expect(locks?.statement).toBe(named.locks?.[0]);
    expect(locks?.value).toMatch(/RECORD PRIMARY S,REC_NOT_GAP GRANTED 1/);
    expect(locks?.value).toMatch(/RECORD PRIMARY X,REC_NOT_GAP WAITING 1/);
  });
});
