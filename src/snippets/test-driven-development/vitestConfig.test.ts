import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import config from "@/snippets/test-driven-development/vitest.config";

/*
 * research/verify/test-driven-development/run.mjs ran the kata's suite with this file after every
 * commit (vitest run --config vitest.config.ts --coverage.enabled). Vitest options:
 * https://vitest.dev/config/ and https://vitest.dev/config/coverage
 */
const results = new Map(
  readFileSync(
    resolve(process.cwd(), "evidence/verify/test-driven-development/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);

describe("test-driven-development vitest.config.ts", () => {
  it("runs the tests next to the code and measures v8 coverage of the code only", () => {
    expect(config.test?.include).toEqual(["src/**/*.test.ts"]);
    expect(config.test?.coverage).toMatchObject({
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
    });
  });

  it("sets no coverage threshold", () => {
    expect(config.test?.coverage).not.toHaveProperty("thresholds");
  });

  it("is the file the recorded runs used", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/test-driven-development/vitest.config.ts"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("config_sha256"));
  });
});
