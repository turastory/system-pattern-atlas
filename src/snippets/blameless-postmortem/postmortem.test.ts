import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import example from "@/snippets/blameless-postmortem/postmortem.example.md?raw";
import {
  impactFromLog,
  lintPostmortem,
  renderMarkdown,
  simulateFollowUp,
  type Postmortem,
} from "@/snippets/blameless-postmortem/postmortem";

const impact = impactFromLog([
  { tMs: 0, status: 200 },
  { tMs: 1000, status: 500 },
  { tMs: 2000, status: 503 },
  { tMs: 3000, status: 200 },
]);

const blameful: Postmortem = {
  title: "Orders failed",
  date: "2026-12-07",
  owner: "ops-team, on-call",
  summary: "A config push broke orders.",
  impact,
  timeline: [],
  rootCause: "Operator error: the operator pushed the flag without checking.",
  factors: [],
  actionItems: [
    { id: "B1", title: "Retrain the operator", kind: "mitigate", priority: "P2" },
    { id: "B2", title: "Improve alerting", kind: "detect", priority: "P2" },
  ],
};

const factors: Postmortem = {
  ...blameful,
  owner: "orders-sre",
  rootCause: "The pricing_v2 code path fails 60% of order requests.",
  factors: [{ id: "F2", text: "No test exercised the pricing_v2 path." }],
  actionItems: [
    {
      id: "A1",
      title: "Add an integration test for pricing_v2",
      kind: "prevent",
      priority: "P0",
      owner: "pricing-team",
      bug: "LAB-101",
      factor: "F2",
    },
    {
      id: "A4",
      title: "Add a one-command rollback to the runbook",
      kind: "mitigate",
      priority: "P2",
      owner: "orders-sre",
      bug: "LAB-104",
    },
  ],
};

describe("postmortem", () => {
  it("counts 5xx answers as failed, with the first and last failure", () => {
    expect(impact).toEqual({
      requests: 4,
      failed: 2,
      failedShare: 0.5,
      firstFailureMs: 1000,
      lastFailureMs: 2000,
    });
  });

  it("flags the bad postmortem's mistakes, one finding each", () => {
    expect(lintPostmortem(blameful).map((f) => `${f.rule}@${f.where}`)).toEqual([
      "no-single-owner@owner",
      "blame@rootCause",
      "people-fix@B1",
      "no-owner@B1",
      "no-bug@B1",
      "vague@B2",
      "no-owner@B2",
      "no-bug@B2",
      "flat-priority@actionItems",
      "no-prevent@actionItems",
      "no-p0-p1@actionItems",
    ]);
  });

  it("passes a write-up of contributing factors with owned, prioritised items", () => {
    expect(lintPostmortem(factors)).toEqual([]);
  });

  it("renders the sections and the action item table", () => {
    const md = renderMarkdown(factors);
    for (const heading of [
      "## Impact",
      "## Timeline",
      "## Contributing factors",
      "## Action items",
    ])
      expect(md).toContain(heading);
    expect(md).toContain(
      "| Add an integration test for pricing_v2 | prevent | P0 | pricing-team | LAB-101 | F2 |",
    );
  });

  it("works tracked items by priority and untracked ones smallest first", () => {
    const items = [
      { id: "big", title: "Big", kind: "prevent", priority: "P0", effortWeeks: 2, blocks: true },
      { id: "small", title: "Small", kind: "mitigate", priority: "P2", effortWeeks: 0.5 },
    ] as const;
    const tracked = simulateFollowUp({
      items,
      tracked: true,
      capacityPerWeek: 1,
      weeks: 8,
      recurrenceWeek: 6,
    });
    expect(tracked.closedWeek).toEqual({ big: 2, small: 2.5 });
    expect(tracked.blocked).toBe(true);
    const untracked = simulateFollowUp({
      items,
      tracked: false,
      capacityPerWeek: 0.25,
      weeks: 8,
      recurrenceWeek: 6,
    });
    expect(untracked.closedWeek).toEqual({ small: 2, big: null });
    expect(untracked.blocked).toBe(false);
  });
});

describe("postmortem.example.md", () => {
  it("is the recorded run's write-up and has every section a reviewer checks", () => {
    for (const heading of [
      "## Summary",
      "## Impact",
      "## Timeline",
      "## Root cause and trigger",
      "## Contributing factors",
      "## Action items",
    ])
      expect(example).toContain(heading);
    const rows = readFileSync(
      resolve(process.cwd(), "evidence/verify/blameless-postmortem/results.tsv"),
      "utf8",
    );
    const failed = rows
      .split("\n")
      .find((line) => line.split("\t")[6] === "failed")
      ?.split("\t")[7];
    expect(example).toContain(`failed: ${failed} (`);
    for (const id of ["A1", "A2", "A3", "A4"]) expect(example).toContain(`LAB-10${id[1]}`);
  });
});
