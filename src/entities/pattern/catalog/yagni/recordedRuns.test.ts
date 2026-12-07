import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/yagni/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/yagni/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => /^[a-z_]+=[0-9]+$/.test(pair))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), Number(pair.slice(eq + 1))];
      }),
  );
const list = (key: string): string => /list=(\S*)/.exec(meta[key] ?? "")?.[1] ?? "";

describe("yagni recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.actionlint).toBe(RECORDED.actionlint);
  });

  it("counts files, lines, tests and exported names", () => {
    for (const [key, row] of [
      ["shape_simple", RECORDED.shape.simple],
      ["shape_plugin", RECORDED.shape.plugin],
      ["shape_simple-json", RECORDED.shape.simpleJson],
      ["shape_plugin-json", RECORDED.shape.pluginJson],
    ] as const)
      expect(fields(key), key).toMatchObject({
        code_files: row.codeFiles,
        test_files: row.testFiles,
        code_lines: row.codeLines,
        test_lines: row.testLines,
        test_funcs: row.tests,
        exported: row.exported,
        interfaces: row.interfaces,
      });
  });

  it("records the diff of both changes", () => {
    for (const change of ["stream", "json"] as const)
      for (const variant of ["simple", "plugin"] as const) {
        const key = `change_${change}_${variant}`;
        const recorded = RECORDED.change[change][variant];
        expect(list(key), key).toBe(
          recorded.files.map((d) => `${d.file}:+${d.added}-${d.removed}`).join(","),
        );
        expect(fields(key), key).toMatchObject({
          files: recorded.files.length,
          new_files: recorded.files.filter((d) => "created" in d && d.created).length,
          touched_code_lines: recorded.touchedCodeLines,
        });
      }
  });

  it("passes go vet and go test in every state", () => {
    for (const state of [
      "simple",
      "simple-stream",
      "simple-json",
      "plugin",
      "plugin-stream",
      "plugin-json",
    ])
      expect(meta[`test_${state}`], state).toBe("PASS");
  });

  it("records what deadcode reported", () => {
    for (const variant of ["simple", "plugin"] as const)
      expect(list(`deadcode_${variant}`), variant).toBe(RECORDED.deadcode[variant].join(","));
  });
});
