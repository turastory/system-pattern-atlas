import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  commitAt,
  engineOf,
  outcomeOf,
  peakWaiting,
  runEnd,
  SCENARIOS,
  sessionsOf,
  stateAt,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  waitingAt,
} from "@/entities/pattern/catalog/metadata-lock/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/metadata-lock/verifiedRuns";

const session = (scenario: (typeof SCENARIOS)[number], name: string) => {
  const found = sessionsOf({ scenario }).find((item) => item.name === name);
  if (!found) throw new Error(`no session ${name} in ${scenario}`);
  return found;
};

describe("metadata lock recorded runs", () => {
  it("matches results.tsv", () => {
    const tsv = readFileSync(
      resolve(process.cwd(), "evidence/verify/metadata-lock/results.tsv"),
      "utf8",
    );
    const rows = tsv.trimEnd().split("\n").slice(1);
    const parsed: Record<string, Record<string, string>> = {};
    for (const row of rows) {
      const [scenario = "", key = "", ...rest] = row.split("\t");
      (parsed[scenario] ??= {})[key] = rest.join("\t");
    }
    expect(VERIFIED).toEqual(parsed);
  });

  it("names the servers it ran on", () => {
    expect(engineOf("mysql-queue")).toBe("MySQL 8.4.13");
    expect(engineOf("pg-queue")).toBe("PostgreSQL 17.12");
    expect(VERIFIED["mysql-queue"]?.["lock_wait_timeout.global"]).toBe("31536000");
    expect(VERIFIED["pg-queue"]?.["lock_timeout.default"]).toBe("0");
  });
});

describe("metadata lock model", () => {
  it("ends each run as recorded", () => {
    expect(SCENARIOS.map(outcomeOf)).toEqual([
      "queued",
      "gave-up",
      "end-wait",
      "queued",
      "gave-up",
    ]);
  });

  it("holds A's shared lock until its COMMIT and makes B, C and D wait behind it", () => {
    const a = session("mysql-queue", "A");
    expect(a).toMatchObject({ lock: "SHARED_READ", granted: true });
    expect(session("mysql-queue", "B")).toMatchObject({ lock: "EXCLUSIVE", granted: false });
    expect(session("mysql-queue", "C")).toMatchObject({ lock: "SHARED_READ", granted: false });
    expect(session("mysql-queue", "D")).toMatchObject({ lock: "SHARED_WRITE", granted: false });
    expect(waitingAt({ scenario: "mysql-queue" }, 2000).map((item) => item.name)).toEqual([
      "B",
      "C",
      "D",
    ]);
    expect(peakWaiting({ scenario: "mysql-queue" })).toBe(3);
    // Everything behind A finishes within 15 ms of its COMMIT.
    for (const name of ["B", "C", "D"])
      expect(session("mysql-queue", name).end - commitAt("mysql-queue")).toBeLessThan(30);
  });

  it("uses PostgreSQL's lock modes in the PostgreSQL runs", () => {
    expect(session("pg-queue", "A")).toMatchObject({ lock: "AccessShareLock", granted: true });
    expect(session("pg-queue", "B")).toMatchObject({
      lock: "AccessExclusiveLock",
      granted: false,
    });
    expect(session("pg-queue", "C")).toMatchObject({ lock: "AccessShareLock", granted: false });
    expect(session("pg-queue", "D")).toMatchObject({ lock: "RowExclusiveLock", granted: false });
  });

  it("lets the queue go when the DDL gives up, while A is still open", () => {
    for (const [scenario, code] of [
      ["mysql-timeout", "1205"],
      ["pg-lock-timeout", "55P03"],
    ] as const) {
      const b = session(scenario, "B");
      expect(b.result).toBe(code);
      expect(b.end - b.spans[0]!.from).toBeGreaterThanOrEqual(2000);
      expect(b.end - b.spans[0]!.from).toBeLessThan(2100);
      expect(stateAt(session(scenario, "C"), b.end + 10)).toBe("done");
      expect(stateAt(session(scenario, "A"), b.end + 10)).toBe("holding");
    }
  });

  it("builds the index while writes go on, then waits at the end", () => {
    const b = session("mysql-inplace-end", "B");
    expect(b.spans.map((span) => span.activity)).toEqual(["running", "waiting"]);
    expect(b.spans[0]?.to).toBe(1296);
    expect(session("mysql-inplace-end", "D").spans[0]?.activity).toBe("running");
    expect(session("mysql-inplace-end", "C")).toMatchObject({ lock: "SHARED_READ" });
    expect(b.end - commitAt("mysql-inplace-end")).toBeLessThan(30);
  });

  it("loops the queue on the card", () => {
    expect(THUMBNAIL_KEY.scenario).toBe("mysql-queue");
    expect(runEnd(THUMBNAIL_KEY)).toBe(3029);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeLessThan(THUMBNAIL_SCENARIO.playMs);
  });
});
