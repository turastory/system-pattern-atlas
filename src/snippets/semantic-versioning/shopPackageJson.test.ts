import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import manifest from "@/snippets/semantic-versioning/shop.package.json?raw";
import { bounds, maxSatisfying } from "@/snippets/semantic-versioning/semver";

/*
 * research/verify/semantic-versioning/run.sh reads this file's ranges and installs them with the
 * real npm CLI (11.19.0) from a local registry that serves the lab packages; results.tsv holds
 * what npm resolved and wrote to package-lock.json.
 */
const doc = JSON.parse(manifest) as {
  dependencies: Record<string, string>;
  scripts: Record<string, string>;
};
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/semantic-versioning/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const field = (key: string, name: string) =>
  new RegExp(`(?:^| )${name}=(\\S+)`).exec(results.get(key) ?? "")?.[1];

describe("shop.package.json", () => {
  it("is the file the recorded run installed", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/semantic-versioning/shop.package.json"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(results.get("snippet_sha256"));
    expect(results.get("npm")).toBe("11.19.0");
  });

  it("uses caret ranges that stay inside one major (or one 0.y minor)", () => {
    expect(bounds(doc.dependencies["@lab/money"] ?? "")).toEqual({
      lower: "1.2.0",
      upper: "2.0.0",
    });
    expect(bounds(doc.dependencies["@lab/draft"] ?? "")).toEqual({
      lower: "0.2.0",
      upper: "0.3.0",
    });
  });

  it("resolved as the range says in each recorded scenario", () => {
    const money = doc.dependencies["@lab/money"] ?? "";
    for (const [scenario, installed] of [
      ["mislabel", "1.4.0"],
      ["major", "1.3.1"],
      ["repair", "1.5.0"],
    ] as const) {
      const published = (results.get(`published_${scenario}`) ?? "").split(",");
      expect(field(`npm_${scenario}`, "installed"), scenario).toBe(installed);
      expect(maxSatisfying(published, money), scenario).toBe(installed);
    }
    expect(field("npm_mislabel", "check")).toBe("FAIL");
    expect(field("npm_major", "check")).toBe("PASS");
    expect(field("npm_zero", "installed")).toBe("0.2.1");
  });

  it("installs from the lockfile in CI", () => {
    expect(doc.scripts["install:ci"]).toBe("npm ci");
    expect(results.get("lock_ci")).toContain("installed=1.3.1");
    expect(results.get("lock_ci")).toContain("lock_unchanged=true");
    expect(field("lock_update", "installed")).toBe("1.4.0");
  });
});
