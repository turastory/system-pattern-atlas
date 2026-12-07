import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/builder/tsconfig.options.json?raw";

/*
 * research/verify/builder/run.sh compiles the lab with this file using tsc 6.0.3: with
 * exactOptionalPropertyTypes on, a caller forwarding `retries: number | undefined` into an
 * options object fails with TS2379; with it off, the same file compiles and the spread in the
 * lab's createClient sets retries to undefined at run time. The TypeScript docs
 * (https://www.typescriptlang.org/tsconfig/#exactOptionalPropertyTypes) describe the flag;
 * `strict` does not include it. This test keeps the file in line with that run.
 */
const options = JSON.parse(config).compilerOptions;
const results = readFileSync(resolve(process.cwd(), "evidence/verify/builder/results.tsv"), "utf8");

describe("builder tsconfig.options.json", () => {
  it("turns on exactOptionalPropertyTypes next to strict", () => {
    expect(options.strict).toBe(true);
    expect(options.exactOptionalPropertyTypes).toBe(true);
    expect(options.noEmit).toBe(true);
  });

  it("rejected the undefined option and the added positional argument in the recorded run", () => {
    expect(results).toContain("tsc\t6.0.3");
    expect(results).toContain("ts_exact\terrors=1 codes=TS2379");
    expect(results).toContain("ts_loose\terrors=0 codes=none");
    expect(results).toContain("ts_runtime_loose\tretries=undefined");
    expect(results).toContain("ts_added\tpositional_errors=12 options_errors=0");
  });
});
