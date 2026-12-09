import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  agreement,
  apply,
  enabled,
  explore,
  initial,
  valence,
  type Event,
  type Protocol,
  type Rule,
  type Value,
} from "@/snippets/flp-impossibility/consensus";

// The Go model (consensus.go) recorded these in research/verify/flp-impossibility/run.sh.
const results = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/flp-impossibility/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => [line.slice(0, line.indexOf("\t")), line.slice(line.indexOf("\t") + 1)]),
);
const fields = (name: string) =>
  Object.fromEntries((results[name] ?? "").split(" ").map((pair) => pair.split("=")));

const split: Value[] = [0, 1, 1];

describe("flp consensus model", () => {
  it.each([
    ["keep", false, 1],
    ["keep", false, 2],
    ["coordinator", false, 2],
    ["coordinator", false, 3],
    ["coordinator", true, 2],
  ] as const)(
    "explores the same graph as the Go model: %s crash=%s rounds=%d",
    (rule, crash, r) => {
      const report = explore(
        { rule: rule as Rule, maxRound: r, allowCrash: crash },
        initial(split),
      );
      const go = fields(`explore_${rule}_crash_${crash}_r${r}`);
      expect(String(report.states)).toBe(go.states);
      expect(String(report.transitions)).toBe(go.transitions);
      expect(String(report.bivalent)).toBe(go.bivalent);
      expect(String(report.longestUndecided)).toBe(go.longest_undecided);
      expect(report.agreementBroken).toBe(0);
    },
  );

  it("keeps every configuration of the recorded schedule bivalent", () => {
    const pr: Protocol = { rule: "coordinator", maxRound: 100 };
    const steps: Event[] = (results.keep_bivalent_first_18 ?? "").split(",").map((step) => {
      const [proc, from] = step.slice(1).split(":").map(Number);
      return { kind: "step", proc: proc ?? 0, from: from ?? 0 };
    });
    expect(steps).toHaveLength(18);
    let c = initial(split);
    for (const step of steps) {
      expect(enabled(pr, c)).toContainEqual(step);
      c = apply(pr, c, step);
      expect(valence(pr, c, 2)).toBe(3);
    }
    expect(c.procs.every((p) => p.decided === 3 && !p.crashed)).toBe(true);
  });

  it("decides once every process waits for every live one", () => {
    const pr: Protocol = { rule: "coordinator", maxRound: 3, timely: true, allowCrash: true };
    const report = explore(pr, initial(split));
    expect(report.undecidedEnds).toBe(0);
    expect(agreement(initial(split))).toBe(true);
  });
});
