import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { ESLint, type Linter } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";

import { closedLayers, openLayers } from "@/snippets/layered-architecture/layers.eslint";

/*
 * Runs ESLint itself (the site's eslint 10 with the typescript-eslint parser) with the page's
 * config on small files placed in each layer. no-restricted-imports `patterns` with `regex`:
 * https://eslint.org/docs/latest/rules/no-restricted-imports
 * research/verify/layered-architecture/run.sh runs the same config on the whole lab.
 */
const linter = (config: Linter.Config[]) =>
  new ESLint({
    cwd: "/lab",
    overrideConfigFile: true,
    overrideConfig: [
      { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
      ...config,
    ],
  });

async function lint(config: Linter.Config[], filePath: string, from: string) {
  const code = `import type { T } from "${from}";\nexport type U = T;\n`;
  const [result] = await linter(config).lintText(code, { filePath: `/lab/${filePath}` });
  return (result?.messages ?? []).map((message) => `${message.ruleId}: ${message.message}`);
}

const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/layered-architecture/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("layered-architecture layers.eslint.ts", () => {
  it("lets each layer import the layer under it", async () => {
    expect(await lint(closedLayers, "src/presentation/api.ts", "../business/service")).toEqual([]);
    expect(await lint(closedLayers, "src/business/service.ts", "../data/repository")).toEqual([]);
    expect(await lint(closedLayers, "src/data/repository.ts", "./rows")).toEqual([]);
  });

  it("stops every upward import in both layerings", async () => {
    for (const config of [closedLayers, openLayers]) {
      expect(await lint(config, "src/data/repository.ts", "../presentation/dto")).toEqual([
        expect.stringMatching(/^no-restricted-imports: .*Data access sits at the bottom/),
      ]);
      expect(await lint(config, "src/data/repository.ts", "../business/service")).toHaveLength(1);
      expect(await lint(config, "src/business/service.ts", "../presentation/dto")).toEqual([
        expect.stringMatching(/does not know about HTTP/),
      ]);
    }
  });

  it("lets only open layers skip from presentation to data access", async () => {
    expect(await lint(closedLayers, "src/presentation/api.ts", "../data/repository")).toEqual([
      expect.stringMatching(/Closed layers/),
    ]);
    expect(await lint(openLayers, "src/presentation/api.ts", "../data/repository")).toEqual([]);
  });

  it("caught on the recorded lab what the compiler accepted", () => {
    expect(results.get("eslint")).toBe("10.15.0");
    expect(results.get("upward_tsc_errors")).toBe("0");
    expect(results.get("upward_closed_eslint_errors")).toBe("1");
    expect(results.get("relaxed_closed_eslint_errors")).toBe("2");
    expect(results.get("relaxed_open_eslint_errors")).toBe("0");
    expect(results.get("base_closed_eslint_errors")).toBe("0");
  });
});
