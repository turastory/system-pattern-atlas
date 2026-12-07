import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { GROWN_METHODS, RECORDED } from "@/entities/pattern/catalog/facade/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/facade/results.tsv"), "utf8")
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

describe("facade recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
  });

  it("counts how the order clients reach the subsystems", () => {
    const states = [
      ["shape_direct-before", RECORDED.shape.directBefore, 0],
      ["shape_direct-after", RECORDED.shape.directAfter, 0],
      ["shape_facade-before", RECORDED.shape.facadeBefore, RECORDED.shape.facadeBefore.methods],
      ["shape_facade-grown", RECORDED.shape.facadeGrown, RECORDED.shape.facadeGrown.methods],
    ] as const;
    for (const [key, row, methods] of states) {
      expect(fields(key), key).toMatchObject({
        client_subsystem_imports: row.imports,
        client_subsystem_calls: row.calls,
        client_facade_calls: row.facadeCalls,
        client_code_lines: row.lines,
        sequence_tests: row.tests,
        facade_methods: methods,
      });
    }
    expect(fields("shape_facade-after")).toEqual(fields("shape_facade-before"));
    expect(RECORDED.shape.facadeGrown.methods).toBe(GROWN_METHODS.length);
  });

  it("records the diff of the shipping change", () => {
    for (const variant of ["direct", "facade"] as const)
      expect(list(`change_${variant}`)).toBe(
        RECORDED.change[variant].map((d) => `${d.file}:+${d.added}-${d.removed}`).join(","),
      );
  });

  it("passes go vet and go test in every state", () => {
    for (const state of [
      "direct-before",
      "direct-after",
      "facade-before",
      "facade-after",
      "facade-grown",
    ])
      expect(meta[`test_${state}`], state).toBe("PASS");
  });

  it("lists the price preview's dependencies", () => {
    expect(meta["deps_pricepreview_direct-before"]).toBe(
      `count=1 list=${RECORDED.previewDeps.directBefore.join(",")}`,
    );
    expect(meta["deps_pricepreview_facade-before"]).toBe(
      `count=1 list=${RECORDED.previewDeps.facadeBefore.join(",")}`,
    );
    expect(meta["deps_pricepreview_facade-grown"]).toBe(
      `count=5 list=${RECORDED.previewDeps.facadeGrown.join(",")}`,
    );
  });

  it("records depguard per state", () => {
    expect(meta.depguard_config_verify).toBe("OK");
    for (const [key, row] of [
      ["depguard_direct-before", RECORDED.depguard.directBefore],
      ["depguard_facade-before", RECORDED.depguard.facadeBefore],
      ["depguard_facade-after", RECORDED.depguard.facadeAfter],
      ["depguard_facade-grown", RECORDED.depguard.facadeGrown],
    ] as const)
      expect(fields(key), key).toEqual({
        exit: row.issues > 0 ? 1 : 0,
        issues: row.issues,
        files: row.files,
      });
  });
});
