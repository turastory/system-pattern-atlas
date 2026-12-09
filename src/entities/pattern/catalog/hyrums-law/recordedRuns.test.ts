import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/hyrums-law/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/hyrums-law/results.tsv"), "utf8")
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

describe("hyrums-law recorded runs match results.tsv", () => {
  it("records the date, versions and passing checks", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.lab_tests).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.snippet_go_test).toBe("count=10 cpu=1,2,4 PASS");
  });

  it("records which consumers each release broke", () => {
    for (const [variant, broken] of Object.entries(RECORDED.variants)) {
      const f = fields(`hl_variant_${variant}`);
      expect(f.consumers, variant).toBe("10");
      expect(f.broken, variant).toBe(String(broken.length));
      expect(f.list, variant).toBe(broken.map((b) => `${b.name}:${b.failed}/${b.runs}`).join(","));
    }
  });

  it("records the population model", () => {
    for (const row of RECORDED.population.rows) {
      const f = fields(`hl_population_${row.users}`);
      expect(f, String(row.users)).toMatchObject({
        behaviours: String(RECORDED.population.behaviours),
        users: String(row.users),
        depended: String(row.depended),
        watchers: String(row.watchers),
      });
      expect(Number(f.expected)).toBe(row.expected);
      expect(Number(f.sd)).toBe(row.sd);
      expect(Number(f.watch_p)).toBe(RECORDED.population.watchP);
      expect(Number(f.watchers_expected)).toBe(row.watchersExpected);
    }
  });

  it("records the map order and the GODEBUG runs", () => {
    const m = RECORDED.mapOrder;
    expect(meta.hl_map_order).toBe(
      `loops=${m.loops} kitchen=${m.kitchen} gift=${m.gift} ceramic=${m.ceramic}`,
    );
    const g = RECORDED.godebug;
    expect(meta.godebug_default).toBe(
      `default_godebug=${g.default.defaultGodebug} recovered=${g.default.recovered}`,
    );
    expect(meta.godebug_panicnil).toBe(
      `default_godebug=${g.panicnil.defaultGodebug} recovered=${g.panicnil.recovered}`,
    );
    expect(meta.godebug_misspelt).toContain(g.misspelt);
  });
});
