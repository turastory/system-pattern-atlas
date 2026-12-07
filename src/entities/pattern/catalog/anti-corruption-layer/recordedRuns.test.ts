import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  total,
  type CountByFile,
} from "@/entities/pattern/catalog/anti-corruption-layer/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/anti-corruption-layer/results.tsv"), "utf8")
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
const countsOf = (key: string): CountByFile =>
  Object.fromEntries(
    (fields(key).list ?? "")
      .split(",")
      .filter(Boolean)
      .map((item) => {
        const colon = item.lastIndexOf(":");
        return [item.slice(0, colon), Number(item.slice(colon + 1))];
      }),
  );

describe("anti-corruption-layer recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.typescript).toBe(RECORDED.typescript);
    expect(meta.eslint).toBe(RECORDED.eslint);
    expect(meta.node).toBe(RECORDED.node);
  });

  it("starts from two variants that compile", () => {
    expect(fields("baseline_direct").errors).toBe("0");
    expect(fields("baseline_acl").errors).toBe("0");
  });

  it("copies the legacy reads per file", () => {
    for (const variant of ["direct", "acl"] as const) {
      expect(countsOf(`legacy_reads_${variant}`)).toEqual(RECORDED.legacyReads[variant]);
      expect(Number(fields(`legacy_reads_${variant}`).sites)).toBe(
        total(RECORDED.legacyReads[variant]),
      );
    }
  });

  it("copies the errors per file after each legacy change", () => {
    const keys = { statusRename: "status_rename", amountString: "amount_string" } as const;
    for (const change of ["statusRename", "amountString"] as const)
      for (const variant of ["direct", "acl"] as const) {
        const key = `change_${keys[change]}_${variant}`;
        expect(countsOf(key), key).toEqual(RECORDED.changes[change][variant]);
        expect(Number(fields(key).errors), key).toBe(total(RECORDED.changes[change][variant]));
      }
  });

  it("copies the money runs, the fix and the layer's tests", () => {
    for (const variant of ["direct", "acl"] as const) {
      const before = fields(`money_before_fix_${variant}`);
      expect(Number(before.amounts)).toBe(RECORDED.money.amounts);
      expect(Number(before.paths)).toBe(RECORDED.money.paths[variant]);
      for (const count of Object.values(countsOf(`money_before_fix_${variant}`)))
        expect(count).toBe(RECORDED.money.wrongPerPath);
      expect(before.first).toBe(RECORDED.money.firstWrongCents.join("|"));
      for (const count of Object.values(countsOf(`money_after_fix_${variant}`)))
        expect(count).toBe(0);
      expect(fields(`fix_${variant}`)).toEqual({
        edits: String(RECORDED.money.fix[variant].edits),
        files: String(RECORDED.money.fix[variant].files),
      });
    }
    const { cases, failedBefore, failedAfter, amount, got, want } = RECORDED.layerTests;
    expect(fields("layer_tests_before_fix")).toMatchObject({
      cases: String(cases),
      failed: String(failedBefore),
      list: `A-1:AMT=${amount}:got=${got}:want=${want}`,
    });
    expect(fields("layer_tests_after_fix").failed).toBe(String(failedAfter));
  });

  it("copies the unknown status, the layer's size and the ESLint run", () => {
    expect(meta.unknown_status).toContain(`code=${RECORDED.unknownStatus.code}`);
    expect(meta.unknown_status).toContain("acl=unknown_legacy_status_03");
    expect(meta.unknown_status).toContain(`is_${RECORDED.unknownStatus.directEmail}.`);
    expect(fields("layer_size")).toEqual({
      fromLegacy_lines: String(RECORDED.layerSize.translatorLines),
      order_model_lines: String(RECORDED.layerSize.modelLines),
    });
    expect(fields("eslint_direct").files).toBe(String(RECORDED.eslintFlagged.direct));
    expect(fields("eslint_acl").files).toBe(String(RECORDED.eslintFlagged.acl));
  });
});
