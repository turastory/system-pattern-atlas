import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  outcomeOf,
  RECORDED,
  runFor,
  type Params,
} from "@/entities/pattern/catalog/deadlock/simulation";
import {
  balancesAt,
  closingStep,
  endKind,
  errorLine,
  graphAt,
  liveOutcome,
  lockGraph,
  momentAt,
  ORDER_CHECK,
  rowsChanged,
  stepArgument,
  viewsAt,
  waitSpans,
} from "@/entities/pattern/catalog/deadlock/stage";
import { VERIFIED } from "@/entities/pattern/catalog/deadlock/verifiedRuns";

const run = (params: Params) => runFor(VERIFIED, params);
const settled = (cursor: number) => ({ cursor, cycle: false });

describe("deadlock stage", () => {
  it("derives the same locks from the statements that performance_schema.data_locks recorded", () => {
    for (const params of RECORDED.filter((p) => p.db === "mysql")) {
      const recorded = run(params);
      recorded.steps.forEach((step, index) => {
        const label = `${params.scenario} step ${index + 1}`;
        const graph = lockGraph(recorded, index + 1);
        const rows = step.locks ?? [];
        const granted: Record<string, number[]> = { T1: [], T2: [] };
        const waiting: Record<string, number> = {};
        for (const lock of rows) {
          if (lock.status === "GRANTED") granted[lock.session]?.push(Number(lock.data));
          else waiting[lock.session] = Number(lock.data);
        }
        expect(graph.holds, label).toEqual({
          T1: (granted.T1 ?? []).sort((a, b) => a - b),
          T2: (granted.T2 ?? []).sort((a, b) => a - b),
        });
        expect(graph.waits, label).toEqual(waiting);
      });
    }
  });

  it("ends every recorded run with its outcome, its balances and no lock held", () => {
    for (const params of RECORDED) {
      const recorded = run(params);
      const label = JSON.stringify(params);
      const end = settled(recorded.steps.length);
      const outcome = liveOutcome(recorded, end);
      const expected = { retried: "deadlock", timeout: "timeout", queued: "queued" }[
        outcomeOf(recorded)
      ];
      expect(outcome.kind, label).toBe(expected);
      expect(endKind(recorded), label).toBe(expected);
      const final = recorded.final?.state ?? [];
      const balances = balancesAt(recorded, recorded.steps.length);
      expect([balances[1], balances[2]], label).toEqual([final[0]?.value, final[1]?.value]);
      expect(balances.total, label).toBe(final.reduce((sum, row) => sum + row.value, 0));
      expect(lockGraph(recorded, recorded.steps.length), label).toEqual({
        holds: { T1: [], T2: [] },
        waits: {},
        cycle: false,
      });
    }
  });

  it("finds the cycle at step 6 when the order is opposite, and none in id order", () => {
    for (const params of RECORDED) {
      const label = JSON.stringify(params);
      expect(closingStep(run(params)), label).toBe(params.scenario === "same-order" ? null : 6);
    }
    const cycle = graphAt(run({ db: "postgresql", scenario: "opposite-order" }), {
      cursor: 6,
      cycle: true,
    });
    expect(cycle).toEqual({ holds: { T1: [1], T2: [2] }, waits: { T1: 2, T2: 1 }, cycle: true });
  });

  it("stands the cycle for the first half of step 6, then shows the recorded result", () => {
    const innodb = run({ db: "mysql", scenario: "opposite-order" });
    expect(momentAt(innodb, 6, 0.2)).toEqual({ cursor: 6, cycle: true });
    expect(momentAt(innodb, 6, 0.6)).toEqual({ cursor: 6, cycle: false });
    expect(momentAt(innodb, 5, 0.2)).toEqual({ cursor: 5, cycle: false });
    const standing = viewsAt(innodb, { cursor: 6, cycle: true });
    expect(standing.slice(4, 6).map((view) => view.kind)).toEqual(["waiting", "waiting"]);
    expect(waitSpans(innodb, { cursor: 6, cycle: true }, 0.3)).toEqual([
      { session: "T1", from: 5, to: 6.3, open: true },
      { session: "T2", from: 6, to: 6.3, open: true },
    ]);
    expect(liveOutcome(innodb, { cursor: 6, cycle: true })).toEqual({ kind: "cycle" });
  });

  it("names the victim, its code and how long the closing request took on each engine", () => {
    expect(liveOutcome(run({ db: "mysql", scenario: "opposite-order" }), settled(6))).toEqual({
      kind: "deadlock",
      victim: "T2",
      code: "1213",
      sqlstate: "40001",
      ms: 8,
    });
    expect(liveOutcome(run({ db: "postgresql", scenario: "opposite-order" }), settled(6))).toEqual({
      kind: "deadlock",
      victim: "T2",
      code: "40P01",
      sqlstate: "40P01",
      ms: 1002,
    });
    const heavy = run({ db: "mysql", scenario: "heavy-closer" });
    expect(liveOutcome(heavy, settled(6))).toMatchObject({ victim: "T1", code: "1213", ms: 6 });
    expect(rowsChanged(heavy, { cursor: 6, cycle: true })).toEqual({ T1: 1, T2: 4 });
    expect(rowsChanged(heavy, settled(6))).toEqual({ T1: 0, T2: 5 });
  });

  it("with detection off shows the cycle, then both UPDATEs time out with 1205", () => {
    const off = run({ db: "mysql", scenario: "detect-off" });
    expect(graphAt(off, { cursor: 6, cycle: true }).cycle).toBe(true);
    expect(liveOutcome(off, settled(6))).toEqual({ kind: "timeout", sessions: ["T1"], ms: 2020 });
    expect(liveOutcome(off, settled(7))).toEqual({
      kind: "timeout",
      sessions: ["T1", "T2"],
      ms: 2020,
    });
    expect(balancesAt(off, off.steps.length).total).toBe(480);
  });

  it("shows PostgreSQL's 25P02 refusal and the client lines", () => {
    const pg = run({ db: "postgresql", scenario: "opposite-order" });
    expect(
      pg.steps.map((step) => errorLine(step)).filter((_, index) => [5, 7].includes(index)),
    ).toEqual([
      "ERROR 40P01: deadlock detected",
      "ERROR 25P02: current transaction is aborted, commands ignored until end of transaction block",
    ]);
    expect(errorLine(run({ db: "mysql", scenario: "opposite-order" }).steps[5]!)).toBe(
      "ERROR 1213 (40001): Deadlock found when trying to get lock",
    );
    expect(run({ db: "mysql", scenario: "heavy-closer" }).steps.map(stepArgument)).toEqual([
      null,
      null,
      "id=1",
      "id=2..5",
      "id=2",
      "id=1",
      "id=1",
      "id=2",
      null,
      null,
      null,
    ]);
  });

  it("quotes the lock-order check from the snippet log", () => {
    const log = readFileSync(
      resolve(process.cwd(), "../research/verify/deadlock/verify-snippets.log"),
      "utf8",
    );
    expect(log).toContain(
      `check=typescript-retry-unordered transfers=${ORDER_CHECK.transfers} deadlock_retries=${ORDER_CHECK.retries["call-order"]} `,
    );
    expect(log).toContain(`check=typescript-transfer-ordered transfers=${ORDER_CHECK.transfers} `);
    const claims = readFileSync(resolve(process.cwd(), "../research/claims/deadlock.tsv"), "utf8");
    expect(claims).toContain("lock_deadlocks delta 0");
    expect(VERIFIED.versions[ORDER_CHECK.engine]?.version).toBe("8.4.13");
  });
});
