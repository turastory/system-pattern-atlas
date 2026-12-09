import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED, RUN_NAMES } from "@/entities/pattern/catalog/snowflake-server/recordedRuns";
import { replay } from "@/entities/pattern/catalog/snowflake-server/simulation";
import { BASE, KEYS, RECIPE_KEYS } from "@/snippets/snowflake-server/fleet";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/snowflake-server/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [key, ...rest] = line.split("\t");
      return [key!, rest.join("\t")] as const;
    }),
);
const value = (key: string): string => {
  const row = rows.get(key);
  if (row === undefined) throw new Error(`no row ${key}`);
  return row;
};
/** "a=1 b=2" as strings by name. */
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    value(key)
      .split(" ")
      .map((pair) => pair.split("=") as [string, string]),
  );
const series = (key: string): number[] => value(key).split(",").map(Number);

describe("snowflake-server recorded runs match results.tsv", () => {
  it("records the date, versions, checks and configuration", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("kubeconform")).toBe(RECORDED.kubeconform);
    expect(value("lab_test")).toBe("PASS");
    expect(value("lab_same_on_cpu4")).toBe("true");
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    const c = RECORDED.config;
    expect(fields("config")).toEqual({
      seed: String(c.seed),
      servers: String(c.servers),
      events: String(c.events),
      keys: String(c.keys),
      recipe_keys: String(c.recipeKeys),
      planned_share: String(c.plannedShare),
      miss_share: String(c.missShare),
      sync_every: String(c.syncEvery),
      rebuild_every: String(c.rebuildEvery),
    });
    expect(value("kubeconform_strict_declared")).toBe(RECORDED.kubeconformStrict.declared);
    expect(value("kubeconform_strict_live")).toBe(RECORDED.kubeconformStrict.live);
  });

  it("uses the same configuration as the TypeScript snippet", () => {
    const c = RECORDED.config;
    expect(BASE).toEqual({
      seed: c.seed,
      servers: c.servers,
      events: c.events,
      plannedShare: c.plannedShare,
      missShare: c.missShare,
      syncEvery: c.syncEvery,
      rebuildEvery: c.rebuildEvery,
    });
    expect([KEYS.length, RECIPE_KEYS]).toEqual([c.keys, c.recipeKeys]);
  });

  it.each(RUN_NAMES)("copies run %s", (name) => {
    const run = RECORDED.runs[name];
    expect(fields(`run_${name}`)).toEqual({
      planned: String(run.planned),
      hotfixes: String(run.hotfixes),
      missed: String(run.missed),
      reverted: String(run.reverted),
      rebuilt: String(run.rebuilt),
      final_distinct: String(run.finalDistinct),
      final_drifted: String(run.finalDrifted),
      final_cells: String(run.finalCells),
      peak_distinct: String(run.peakDistinct),
      peak_cells: String(run.peakCells),
      all_distinct_at: String(run.allDistinctAt),
      rebuild_steps: String(run.rebuildSteps),
      rebuild_automated: String(run.rebuildAutomated),
      differs_total: String(run.differsTotal),
      differs_min: String(run.differsMin),
      differs_max: String(run.differsMax),
      unrecorded_total: String(run.unrecordedTotal),
    });
  });

  it.each(RUN_NAMES)("replays run %s with the TypeScript snippet, frame by frame", (name) => {
    const r = replay(name);
    const run = RECORDED.runs[name];
    expect(r.frames.map((f) => f.distinct)).toEqual(series(`series_${name}_distinct`));
    expect(r.frames.map((f) => f.cells)).toEqual(series(`series_${name}_cells`));
    const last = r.frames.at(-1)!;
    const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
    expect([
      r.planned,
      r.hotfixes,
      r.missed,
      r.reverted,
      r.rebuilt,
      last.distinct,
      last.drifted,
      last.cells,
      Math.max(...r.frames.map((f) => f.distinct)),
      Math.max(...r.frames.map((f) => f.cells)),
      r.frames.findIndex((f) => f.distinct === BASE.servers),
      r.rebuild.steps,
      r.rebuild.isAutomated,
      sum(r.rebuild.differs),
      Math.min(...r.rebuild.differs),
      Math.max(...r.rebuild.differs),
      sum(r.rebuild.unrecorded),
    ]).toEqual([
      run.planned,
      run.hotfixes,
      run.missed,
      run.reverted,
      run.rebuilt,
      run.finalDistinct,
      run.finalDrifted,
      run.finalCells,
      run.peakDistinct,
      run.peakCells,
      run.allDistinctAt,
      run.rebuildSteps,
      run.rebuildAutomated,
      run.differsTotal,
      run.differsMin,
      run.differsMax,
      run.unrecordedTotal,
    ]);
  });
});
