import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/conways-law/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/conways-law/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), pair.slice(eq + 1)];
      }),
  );

describe("conways-law recorded runs match results.tsv", () => {
  it("records the date, versions and passing checks", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.codeowners).toBe(RECORDED.codeowners);
    expect(meta.lab_tests).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.snippet_go_test).toBe("count=10 cpu=1,2,4 PASS");
  });

  it("drew the same feature requests", () => {
    const f = fields("cl_features");
    const { features } = RECORDED;
    expect(f).toMatchObject({
      seed: String(RECORDED.seed),
      features: String(features.total),
      catalog: String(features.catalog),
      order: String(features.order),
      payment: String(features.payment),
      ui_api: String(features.uiApi),
      api_db: String(features.apiDb),
      ui_db: String(features.uiDb),
      cross: String(features.cross),
    });
    expect(fields("cl_reorg").at).toBe(String(RECORDED.reorgAt));
  });

  it("records what each organization built", () => {
    for (const run of Object.values(RECORDED.runs)) {
      const f = fields(run.key);
      expect(Number(f.features), run.key).toBe(run.features);
      expect(Number(f.teams_per_feature), run.key).toBe(run.teamsPerFeature);
      expect(Number(f.single_team_share), run.key).toBe(run.singleTeamShare);
      expect(Number(f.handoffs_per_feature), run.key).toBe(run.handoffsPerFeature);
      expect(Number(f.internal), run.key).toBe(run.internal);
      expect(Number(f.published), run.key).toBe(run.published);
      expect(Number(f.detours), run.key).toBe(run.detours);
      expect(Number(f.duplicates), run.key).toBe(run.duplicates);
      expect(Number(f.violations), run.key).toBe(run.violations);
      expect(Number(f.propagation_cost), run.key).toBe(run.propagationCost);
      expect(f.channels_used, run.key).toBe(run.channelsUsed.join(","));
      expect(Number(f.mismatched_edges), run.key).toBe(run.mismatchedEdges);
      expect(Number(f.mismatch_features), run.key).toBe(run.mismatchFeatures);
      expect(f.edges, run.key).toBe(run.edges.map(([a, b]) => `${a}>${b}`).join(","));
    }
  });
});
