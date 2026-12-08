import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/test-double/mockery.yml?raw";

/*
 * mockery v3.9.2 generated the lab's StoreMock from this file (`--config`) on 2026-12-08, in every
 * state of research/verify/test-double/lab; run.sh keeps that file, records its sha256 and compiles
 * it with go vet and go test. Parameter names: https://vektra.github.io/mockery/latest/configuration/
 */
const PARAMETERS = new Set([
  "all",
  "dir",
  "filename",
  "force-file-write",
  "formatter",
  "pkgname",
  "structname",
  "template",
  "packages",
]);
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/test-double/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const doc = parse(config) as Record<string, unknown> & {
  packages: Record<string, { interfaces: Record<string, { config: Record<string, string> }> }>;
};

describe("test-double mockery.yml", () => {
  it("uses only documented parameters", () => {
    for (const key of Object.keys(doc)) expect(PARAMETERS.has(key), key).toBe(true);
    const store = doc.packages["tdlab/store"]?.interfaces.Store?.config ?? {};
    for (const key of Object.keys(store)) expect(PARAMETERS.has(key), key).toBe(true);
  });

  it("generates a matryer mock of store.Store into the wallet tests", () => {
    expect(doc.template).toBe("matryer");
    expect(doc.packages["tdlab/store"]?.interfaces.Store?.config).toEqual({
      dir: "wallet",
      filename: "store_mock_test.go",
      pkgname: "wallet",
      structname: "StoreMock",
    });
  });

  it("is the file mockery ran on, and the mock compiled in every state", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/test-double/mockery.yml"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("config_sha256"));
    expect(results.get("mockery")).toBe("github.com/vektra/mockery/v3@v3.9.2");
    for (const state of ["v1", "v2-drift", "v1-refactor"]) {
      expect(results.get(`mockery_${state}`), state).toMatch(/^generated sha256=[0-9a-f]{64}$/);
      expect(results.get(`vet_${state}`), state).toBe("PASS");
    }
  });

  it("generated the same mock after the store changed what Balance means", () => {
    expect(results.get("mockery_v2-drift")).toBe(results.get("mockery_v1"));
  });
});
