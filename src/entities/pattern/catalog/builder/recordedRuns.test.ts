import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  CALL_SITES,
  RECORDED,
  SETTINGS,
  VARIANTS,
  wantedValues,
} from "@/entities/pattern/catalog/builder/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/builder/results.tsv"), "utf8")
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
const BENCH = {
  positional: "Positional",
  config: "Config",
  builder: "Builder",
  funcopts: "FuncOpts",
} as const;

describe("builder recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.node).toBe(RECORDED.node);
    expect(meta.tsc).toBe(RECORDED.tsc);
    expect(meta.test_before).toBe("PASS");
  });

  it("copies the call-site counts, and the positional sites write every setting", () => {
    for (const variant of VARIANTS) {
      const row = fields(`count_${variant}`);
      expect(Number(row.sites)).toBe(RECORDED.count[variant].sites);
      expect(Number(row.values)).toBe(RECORDED.count[variant].values);
      expect(Number(row.lib_lines)).toBe(RECORDED.count[variant].libLines);
    }
    expect(CALL_SITES).toHaveLength(RECORDED.count.positional.sites);
    expect(RECORDED.count.positional.values).toBe(CALL_SITES.length * (1 + SETTINGS.length));
    expect(RECORDED.count.builder.values).toBe(wantedValues());
  });

  it("copies what adding a setting broke", () => {
    for (const variant of VARIANTS) {
      const row = fields(`added_${variant}`);
      expect(Number(row.broken_sites)).toBe(RECORDED.added[variant].broken);
      expect(Number(row.lib_added)).toBe(RECORDED.added[variant].libAdded);
      expect(Number(row.lib_removed)).toBe(RECORDED.added[variant].libRemoved);
    }
  });

  it("copies the retries of the call sites that asked for 0", () => {
    expect(meta.retries_asked_zero).toBe(
      VARIANTS.map((variant) => `${variant}=${RECORDED.retriesAskedZero[variant].join(",")}`).join(
        " ",
      ),
    );
  });

  it("copies the benchmark medians and the escape analysis", () => {
    for (const variant of VARIANTS) {
      const row = fields(`bench_${BENCH[variant]}`);
      expect(row.runs).toBe("6");
      expect(Number(row.median_ns)).toBe(RECORDED.bench[variant].ns);
      expect(Number(row.allocs)).toBe(RECORDED.bench[variant].allocs);
      expect(Number(row.bytes)).toBe(RECORDED.bench[variant].bytes);
    }
    const escape = fields("escape_FuncOpts");
    expect(Number(escape.closures_not_escaping)).toBe(RECORDED.escape.closuresNotEscaping);
    expect(Number(escape.closures_to_heap)).toBe(RECORDED.escape.closuresToHeap);
  });

  it("copies the TypeScript runs", () => {
    expect(meta.ts_before).toBe(
      `positional_errors=${RECORDED.ts.before.positional} options_errors=${RECORDED.ts.before.options}`,
    );
    expect(meta.ts_added).toBe(
      `positional_errors=${RECORDED.ts.added.positional} options_errors=${RECORDED.ts.added.options}`,
    );
    expect(meta.ts_exact).toBe(
      `errors=${RECORDED.ts.exact.errors} codes=${RECORDED.ts.exact.code}`,
    );
    expect(meta.ts_loose).toBe(`errors=${RECORDED.ts.loose.errors} codes=none`);
    expect(meta.ts_runtime_loose).toBe(`retries=${RECORDED.ts.runtimeLoose}`);
  });
});
