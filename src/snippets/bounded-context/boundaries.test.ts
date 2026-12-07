import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";

import boundaries from "@/snippets/bounded-context/boundaries.eslint";

/*
 * Runs ESLint itself (the site's eslint 10 and typescript-eslint parser) with the page's config
 * on small files placed in each context. no-restricted-imports `patterns` with `regex` and
 * `message`: https://eslint.org/docs/latest/rules/no-restricted-imports
 */
const eslint = new ESLint({
  cwd: "/lab",
  overrideConfigFile: true,
  overrideConfig: [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
    ...boundaries,
  ],
});

async function lint(filePath: string, code: string) {
  const [result] = await eslint.lintText(code, { filePath: `/lab/${filePath}` });
  return (result?.messages ?? []).map((message) => `${message.ruleId}: ${message.message}`);
}

describe("bounded-context boundaries.eslint.ts", () => {
  it("lets each context import its own files and the published events", async () => {
    expect(
      await lint(
        "src/shipping/label.ts",
        'import type { Recipient } from "./recipient";\nimport type { CustomerRegistered } from "../customers/events";\nexport type T = [Recipient, CustomerRegistered];\n',
      ),
    ).toEqual([]);
    expect(
      await lint(
        "src/billing/invoice.ts",
        'import type { BillingAccount } from "./account";\nexport type T = BillingAccount;\n',
      ),
    ).toEqual([]);
  });

  it("stops shipping from reaching into billing and billing into shipping", async () => {
    expect(
      await lint(
        "src/shipping/label.ts",
        'import type { BillingAccount } from "../billing/account";\nexport type T = BillingAccount;\n',
      ),
    ).toEqual([expect.stringMatching(/^no-restricted-imports: .*Shipping has its own model/)]);
    expect(
      await lint(
        "src/billing/tax.ts",
        'import { zone } from "../shipping/route";\nexport const z = zone;\n',
      ),
    ).toEqual([expect.stringMatching(/^no-restricted-imports: .*Billing has its own model/)]);
  });

  it("stops both from reading the customers context's internals", async () => {
    for (const file of ["src/billing/credit.ts", "src/shipping/notify.ts"])
      expect(
        await lint(
          file,
          'import { customersTable } from "../customers/db";\nexport const t = customersTable;\n',
        ),
      ).toEqual([expect.stringMatching(/only through customers\/events/)]);
  });
});
