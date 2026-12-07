import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { ESLint } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";

import { demeter } from "@/snippets/law-of-demeter/demeter.eslint";
import example from "@/snippets/law-of-demeter/order.ts?raw";

/*
 * Runs ESLint itself (the site's eslint 10 with the typescript-eslint parser) with the page's
 * config. no-restricted-syntax takes esquery selectors over the ESTree AST:
 * https://eslint.org/docs/latest/rules/no-restricted-syntax and
 * https://eslint.org/docs/latest/extend/selectors
 * research/verify/law-of-demeter/run.sh runs the same config on the lab's TypeScript files.
 */
const eslint = new ESLint({
  cwd: "/lab",
  overrideConfigFile: true,
  overrideConfig: [
    { files: ["**/*.ts"], languageOptions: { parser: tseslint.parser } },
    ...demeter,
  ],
});

async function reports(code: string, file = "src/client.ts") {
  const [result] = await eslint.lintText(code, { filePath: `/lab/${file}` });
  return (result?.messages ?? []).map((message) => message.ruleId);
}

const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/law-of-demeter/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("law-of-demeter demeter.eslint.ts", () => {
  it("reports a walk through two returned objects", async () => {
    expect(await reports("export const c = (o: any) => o.customer().address().city();")).toEqual([
      "no-restricted-syntax",
    ]);
  });

  it("lets a call on one returned object pass", async () => {
    expect(await reports("export const n = (o: any) => o.customer().name();")).toEqual([]);
  });

  it("passes the page's TypeScript example and skips tests", async () => {
    expect(await reports(example, "src/order.ts")).toEqual([]);
    expect(
      await reports("export const c = (o: any) => o.a().b().c();", "src/order.test.ts"),
    ).toEqual([]);
  });

  it("reads syntax only: builders are reported, property chains are not", async () => {
    expect(
      await reports("export const q = (b: any) => b.where('x').orderBy('id').limit(1);"),
    ).toHaveLength(1);
    expect(await reports("export const c = (o: any) => o.customer.address.city;")).toEqual([]);
  });

  it("matches the recorded run on the lab", () => {
    expect(results.get("eslint")).toBe("10.15.0");
    expect(results.get("eslint_ask")).toBe("reports=12");
    expect(results.get("eslint_builder")).toBe("reports=3");
    expect(results.get("eslint_getters")).toBe("reports=0");
    expect(results.get("eslint_example")).toBe("reports=0");
  });
});
