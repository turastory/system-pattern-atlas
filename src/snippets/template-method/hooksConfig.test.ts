import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/template-method/tsconfig.hooks.json?raw";

/*
 * research/verify/template-method/run.mjs extends this file from the lab and runs the site's
 * tsc on the inheriting import job before and after its base class renames the beforeSave hook.
 * noImplicitOverride (TypeScript 4.3+): https://www.typescriptlang.org/tsconfig/#noImplicitOverride
 */
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/template-method/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const doc = JSON.parse(config) as { compilerOptions: Record<string, unknown> };

describe("template-method tsconfig.hooks.json", () => {
  it("turns on noImplicitOverride under strict", () => {
    expect(doc.compilerOptions.noImplicitOverride).toBe(true);
    expect(doc.compilerOptions.strict).toBe(true);
  });

  it("made tsc ask for override on the three overridden members", () => {
    expect(results.get("rename_base_loose_tsc")).toBe("-");
    expect(results.get("rename_base_hooks_tsc")).toBe("TS4114,TS4114,TS4114");
    expect(results.get("rename_override_base_hooks_tsc")).toBe("-");
  });

  it("turned a silently skipped hook into a build error after the rename", () => {
    expect(results.get("rename_loose_tsc")).toBe("-");
    expect(results.get("rename_loose_without_currency")).toBe("3");
    expect(results.get("rename_hooks_tsc")).toBe("TS4113");
    expect(results.get("rename_hooks_tsc_first")).toMatch(
      /^inherit\/AuditedOrders\.ts\(\d+,\d+\): error TS4113: This member cannot have an 'override' modifier/,
    );
  });
});
