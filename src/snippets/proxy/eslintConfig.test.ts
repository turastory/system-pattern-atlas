import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/proxy/eslint.config.mjs?raw";

/*
 * research/verify/proxy/run.sh lints the lab with this file (ESLint 10.15.0, typescript-eslint
 * parser): 0 errors where only reportProxy.ts imports the real store, 2 where one file imports it
 * statically and one with import(). With no-restricted-syntax off only the static import was
 * caught: ESLint's docs say no-restricted-imports applies to static imports only
 * (https://eslint.org/docs/latest/rules/no-restricted-imports). allowTypeImports is the
 * typescript-eslint option (https://typescript-eslint.io/rules/no-restricted-imports/).
 */
const results = readFileSync(resolve(process.cwd(), "evidence/verify/proxy/results.tsv"), "utf8");

describe("proxy eslint.config.mjs", () => {
  it("restricts the real store by pattern and allows type-only imports", () => {
    expect(config).toContain(
      '"@typescript-eslint/no-restricted-imports": ["error", { patterns: [realStore] }]',
    );
    expect(config).toContain('regex: "(^|/)reportStore$"');
    expect(config).toContain("allowTypeImports: true");
    const regex = new RegExp("(^|/)reportStore$");
    for (const path of ["./reportStore", "../reports/reportStore", "reportStore"])
      expect(regex.test(path), path).toBe(true);
    for (const path of ["./reportProxy", "./reportStore.test", "./myreportStore"])
      expect(regex.test(path), path).toBe(false);
  });

  it("catches dynamic imports with no-restricted-syntax and exempts only the proxy", () => {
    expect(config).toContain("ImportExpression[source.value=/(^|\\\\u002f)reportStore$/]");
    expect(config).toContain('files: ["**/reportProxy.ts"]');
  });

  it("passed ESLint in the recorded run", () => {
    expect(results).toContain("eslint\tv10.15.0");
    expect(results).toContain("eslint_ok\texit=0 files=3 errors=0");
    expect(results).toContain(
      "eslint_bypass\texit=1 files=5 errors=2 rules=@typescript-eslint/no-restricted-imports,no-restricted-syntax flagged=admin.ts,export.ts",
    );
    expect(results).toContain("eslint_bypass-nosyntax\texit=1 files=5 errors=1");
    expect(results).toContain("tsc\tPASS");
  });
});
