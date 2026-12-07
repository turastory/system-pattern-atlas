import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";

import hexagon from "@/snippets/hexagonal-architecture/hexagon.eslint";

/*
 * Runs ESLint itself (the site's eslint 10 and typescript-eslint parser) with the page's config
 * on small files placed in the core and the adapters. no-restricted-imports `paths` and
 * `patterns` with `regex`: https://eslint.org/docs/latest/rules/no-restricted-imports
 */
const eslint = new ESLint({
  cwd: "/lab",
  overrideConfigFile: true,
  overrideConfig: [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
    ...hexagon,
  ],
});

async function lint(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: `/lab/${filePath}` });
  return (result?.messages ?? []).map((message) => `${message.ruleId}: ${message.message}`);
}

describe("hexagonal-architecture hexagon.eslint.ts", () => {
  it("lets the core import its own files", async () => {
    expect(
      await lint(
        "src/orders/core/placeOrder.ts",
        'import type { OrderStore } from "./ports";\nexport type T = OrderStore;\n',
      ),
    ).toEqual([]);
  });

  it("lets an adapter import the core's ports and a driver", async () => {
    expect(
      await lint(
        "src/orders/adapters/sqliteStore.ts",
        'import { DatabaseSync } from "node:sqlite";\nimport type { OrderStore } from "../core/ports";\nexport type T = [OrderStore, DatabaseSync];\n',
      ),
    ).toEqual([]);
  });

  it("stops the core from opening the database or importing an adapter", async () => {
    expect(
      await lint(
        "src/orders/core/placeOrder.ts",
        'import { DatabaseSync } from "node:sqlite";\nexport const db = new DatabaseSync(":memory:");\n',
      ),
    ).toEqual([expect.stringMatching(/^no-restricted-imports: .*OrderStore port/)]);
    expect(
      await lint(
        "src/orders/core/placeOrder.ts",
        'import { sqliteStore } from "../adapters/sqliteStore";\nexport const s = sqliteStore;\n',
      ),
    ).toEqual([expect.stringMatching(/adapters depend on the core/)]);
    expect(
      await lint("src/orders/core/pay.ts", 'import axios from "axios";\nexport const a = axios;\n'),
    ).toEqual([expect.stringMatching(/Technology libraries belong in adapters/)]);
  });

  it("stops a driven adapter from calling a driving adapter", async () => {
    expect(
      await lint(
        "src/orders/adapters/httpPayments.ts",
        'import { cli } from "../drivers/cli";\nexport const c = cli;\n',
      ),
    ).toEqual([expect.stringMatching(/Driven adapters do not call driving adapters/)]);
  });
});
