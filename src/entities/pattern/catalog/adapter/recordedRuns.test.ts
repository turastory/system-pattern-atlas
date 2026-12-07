import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  linesChanged,
  RECORDED,
  type FileDiff,
} from "@/entities/pattern/catalog/adapter/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/adapter/results.tsv"), "utf8")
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
const diffsOf = (key: string): FileDiff[] =>
  (fields(key).list ?? "")
    .split(",")
    .filter(Boolean)
    .map((item) => {
      const match = /^(.+):\+(\d+)-(\d+)$/.exec(item);
      return { file: match?.[1] ?? "", added: Number(match?.[2]), removed: Number(match?.[3]) };
    });

describe("adapter recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
  });

  it("copies where the SDK is imported and called", () => {
    const direct = fields("sdk_use_direct-before");
    expect(Number(direct.checkout_prod_files)).toBe(RECORDED.sdkUse.direct.before.files);
    expect(Number(direct.checkout_prod_sites)).toBe(RECORDED.sdkUse.direct.before.calls);
    expect(direct.list).toBe(
      Object.entries(RECORDED.sdkUse.direct.before.list)
        .map(([file, n]) => `${file}:${n}`)
        .join(","),
    );
    const directAfter = fields("sdk_use_direct-after");
    expect(Number(directAfter.checkout_prod_files)).toBe(RECORDED.sdkUse.direct.after.files);
    expect(Number(directAfter.checkout_prod_sites)).toBe(RECORDED.sdkUse.direct.after.calls);
    for (const [state, value] of [
      ["before", RECORDED.sdkUse.adapted.before],
      ["after", RECORDED.sdkUse.adapted.after],
    ] as const) {
      const row = fields(`sdk_use_adapted-${state}`);
      expect(row.checkout_prod_files).toBe("0");
      expect(row.checkout_test_files).toBe("0");
      expect(Number(row.payments_prod_files)).toBe(value.files);
      expect(Number(row.payments_prod_sites)).toBe(value.calls);
    }
  });

  it("copies the swap diff", () => {
    for (const variant of ["direct", "adapted"] as const) {
      const row = fields(`swap_${variant}`);
      expect(diffsOf(`swap_${variant}`)).toEqual(RECORDED.swap[variant]);
      const { added, removed } = linesChanged(RECORDED.swap[variant]);
      expect(Number(row.added)).toBe(added);
      expect(Number(row.removed)).toBe(removed);
      expect(Number(row.files)).toBe(RECORDED.swap[variant].length);
    }
    expect(fields("swap_adapted").checkout_files).toBe("0");
    expect(fields("swap_direct").checkout_files).toBe("5");
  });

  it("passed go vet and go test in every state, and copies depguard", () => {
    for (const state of ["direct-before", "direct-after", "adapted-before", "adapted-after"])
      expect(meta[`test_${state}`], state).toBe("PASS");
    expect(meta.depguard_config_verify).toBe("OK");
    expect(fields("depguard_adapted-before").issues).toBe(String(RECORDED.depguard.adaptedBefore));
    expect(fields("depguard_adapted-after").issues).toBe(String(RECORDED.depguard.adaptedAfter));
    expect(fields("depguard_direct-before").issues).toBe(String(RECORDED.depguard.directBefore));
  });

  it("copies the benchmark medians", () => {
    const names = {
      chargeDirect: "ChargeDirect",
      chargeAdapter: "ChargeAdapter",
      noopDirect: "NoopDirect",
      noopAdapter: "NoopAdapter",
    } as const;
    for (const [key, name] of Object.entries(names) as [keyof typeof names, string][]) {
      const row = fields(`bench_${name}`);
      expect(row.runs).toBe("6");
      expect(Number(row.median_ns)).toBe(RECORDED.bench[key].ns);
      expect(Number(row.allocs)).toBe(RECORDED.bench[key].allocs);
      expect(Number(row.bytes)).toBe(RECORDED.bench[key].bytes);
    }
  });
});
