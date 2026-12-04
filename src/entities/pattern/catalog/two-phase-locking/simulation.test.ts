import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  simulate,
  THUMBNAIL,
  type SimulationParams,
} from "@/entities/pattern/catalog/two-phase-locking/simulation";
import { measured, VERIFIED } from "@/entities/pattern/catalog/two-phase-locking/verifiedRuns";

const RESULTS = resolve(process.cwd(), "evidence/verify/two-phase-locking/results.tsv");

/** results.tsv read on its own, without the generator, so the two can't share a parsing bug. */
function readResults() {
  const [header = [], ...lines] = readFileSync(RESULTS, "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("verifiedRuns.ts matches results.tsv", () => {
  it("has every recorded step with its value", () => {
    const rows = readResults();
    expect(VERIFIED.runs.flatMap((run) => run.steps)).toHaveLength(rows.length);
    for (const row of rows) {
      const run = VERIFIED.runs.find(
        (candidate) => `${candidate.db}/${candidate.scenario}` === row.run_id,
      );
      const step = run?.steps.find((candidate) => candidate.step === Number(row.step));
      expect(step, `${row.run_id} ${row.step}`).toMatchObject({
        key: row.key,
        statement: row.statement,
        value: row.value,
      });
    }
  });
});

const params = (overrides: Partial<SimulationParams>): SimulationParams => ({
  ...DEFAULT_PARAMS,
  ...overrides,
});

describe("two-phase locking model", () => {
  it("lets T2 sum 90 when each lock is released right after use", () => {
    const run = simulate(params({ policy: "early" }));
    expect(run).toMatchObject({ outcome: "inconsistent", sum: 90 });
  });

  it("gives T2 a sum of 100 under Basic 2PL, with T1 releasing at its lock point", () => {
    const run = simulate(params({ policy: "basic" }));
    expect(run).toMatchObject({ outcome: "serializable", sum: 100 });
    const released = run.frames.find((frame) => frame.step === "write" && frame.item === "y");
    expect(released?.tx.T1.locks).toEqual([]);
    expect(released?.tx.T1.status).toBe("active");
  });

  it("rolls T2 back with T1 under Basic 2PL when T1 rolls back", () => {
    const run = simulate(params({ policy: "basic", t1End: "rollback" }));
    expect(run.outcome).toBe("cascade");
    expect(run.frames.at(-1)?.tx.T2.status).toBe("rolled-back");
    expect(run.frames.at(-1)?.values).toEqual({ x: 50, y: 50 });
  });

  it("holds every lock until COMMIT under Strict 2PL; T2 waits 4 ticks and sums 100", () => {
    const run = simulate(params({ policy: "strict" }));
    expect(run).toMatchObject({ outcome: "serializable", sum: 100 });
    const beforeCommit = run.frames.find((frame) => frame.step === "end" && frame.actor === "T1");
    const previous = run.frames[(beforeCommit?.tick ?? 1) - 1];
    expect(previous?.tx.T1.locks).toHaveLength(2);
    expect(beforeCommit?.tx.T1.locks).toEqual([]);
    expect(run.frames.at(-1)?.tx.T2.waited).toBe(4);
  });

  it("deadlocks when both read x and then both write it, and rolls back T2 as InnoDB did", () => {
    const run = simulate(params({ scenario: "deadlock" }));
    expect(run).toMatchObject({ outcome: "deadlock", victim: "T2" });
    expect(run.frames.at(-1)?.values.x).toBe(40);
    const t2 = VERIFIED.runs
      .find((recorded) => recorded.scenario === "deadlock")
      ?.steps.find((step) => step.session === "T2" && step.key === "update");
    expect(t2?.value).toMatch(/^ERROR 1213 40001/);
    expect(measured("mysql", "deadlock", "final")).toBe("40");
  });

  it("loops the strict transfer on the thumbnail", () => {
    expect(THUMBNAIL).toEqual(DEFAULT_PARAMS);
    expect(simulate(THUMBNAIL).frames).toHaveLength(10);
  });
});
