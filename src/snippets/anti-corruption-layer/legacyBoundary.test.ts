import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";

import boundary from "@/snippets/anti-corruption-layer/legacyBoundary.eslint";

/*
 * Runs ESLint itself (the site's eslint 10 and typescript-eslint parser) with the page's config.
 * no-restricted-imports `patterns` with `regex` and `message`:
 * https://eslint.org/docs/latest/rules/no-restricted-imports
 * research/verify/anti-corruption-layer/run.mjs runs the same config on the lab's two variants.
 */
const eslint = new ESLint({
  cwd: "/lab",
  overrideConfigFile: true,
  overrideConfig: [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
    ...boundary,
  ],
});

async function lint(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: `/lab/${filePath}` });
  return (result?.messages ?? []).map((message) => `${message.ruleId}: ${message.message}`);
}

const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/anti-corruption-layer/results.tsv"),
  "utf8",
);

describe("anti-corruption-layer legacyBoundary.eslint.ts", () => {
  it("lets the layer import the legacy API", async () => {
    expect(
      await lint(
        "src/acl/fromLegacy.ts",
        'import type { LegacyOrder } from "../legacy/api";\nexport type T = LegacyOrder;\n',
      ),
    ).toEqual([]);
  });

  it("stops service code from reading the legacy model", async () => {
    expect(
      await lint(
        "src/billing/invoice.ts",
        'import type { LegacyOrder } from "../legacy/api";\nexport type T = LegacyOrder;\n',
      ),
    ).toEqual([expect.stringMatching(/^no-restricted-imports: .*anti-corruption layer/)]);
    expect(
      await lint(
        "src/billing/invoice.ts",
        'import type { Order } from "../domain/order";\nexport type T = Order;\n',
      ),
    ).toEqual([]);
  });

  it("flagged every direct reader in the recorded run and none behind the layer", () => {
    expect(results).toMatch(/eslint_direct\tfiles=5 /);
    expect(results).toContain("eslint_acl\tfiles=0 list=");
  });
});
