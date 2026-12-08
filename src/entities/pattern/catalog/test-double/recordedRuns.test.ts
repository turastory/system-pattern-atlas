import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  type State,
  type Suite,
} from "@/entities/pattern/catalog/test-double/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/test-double/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)] as const;
    }),
);
const STATES: State[] = ["v1", "v2-drift", "v1-refactor"];
const SUITES: Suite[] = ["contractfilestore", "contractfake", "mock", "fake", "real", "generated"];

describe("test-double recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.get("date")).toBe(RECORDED.date);
    expect(meta.get("go")).toBe(RECORDED.go);
    expect(meta.get("cpu")).toBe(RECORDED.cpu);
    expect(meta.get("mockery")).toBe(`github.com/vektra/mockery/v3@${RECORDED.mockery}`);
  });

  it("counts tests and failures per suite and state", () => {
    for (const state of STATES)
      for (const suite of SUITES) {
        const run = RECORDED.runs[state][suite];
        expect(meta.get(`test_${state}_${suite}`), `${state} ${suite}`).toBe(
          `tests=${run.tests} failed=${run.failed.length} list=${[...run.failed].sort().join(",")}`,
        );
      }
  });

  it("records why each failed test failed", () => {
    const recorded = [...meta.keys()].filter((key) => key.startsWith("fail_"));
    const ours = Object.entries(RECORDED.why).flatMap(([state, reasons]) =>
      Object.entries(reasons).map(([test, why]) => {
        const [suite, name] = test.split("/");
        const key = `fail_${state}_${suite}_${name}`;
        expect(meta.get(key), key).toBe(why);
        return key;
      }),
    );
    expect(ours.sort()).toEqual(recorded.sort());
  });

  it("generated the same mock in every state and vetted every state", () => {
    const sha = meta.get("mockery_v1");
    expect(sha).toMatch(/^generated sha256=/);
    for (const state of STATES) {
      expect(meta.get(`mockery_${state}`), state).toBe(sha);
      expect(meta.get(`vet_${state}`), state).toBe("PASS");
    }
    expect(RECORDED.generatedMockSameInEveryState).toBe(true);
  });

  it("records the diff of each state against v1", () => {
    for (const state of ["v2-drift", "v1-refactor"] as const)
      expect(meta.get(`diff_${state}`), state).toBe(
        RECORDED.diff[state].map((d) => `${d.file}:+${d.added}-${d.removed}`).join(","),
      );
  });
});
