import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  bounds,
  compare,
  maxSatisfying,
  next,
  parse,
  satisfies,
} from "@/snippets/semantic-versioning/semver";

// Recorded npm installs (research/verify/semantic-versioning/run.sh), copied under evidence/.
const results = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/semantic-versioning/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const field = (key: string, name: string) =>
  new RegExp(`(?:^| )${name}=(\\S+)`).exec(results.get(key) ?? "")?.[1];

describe("semver", () => {
  it("orders the precedence example of semver.org item 11", () => {
    const order = [
      "1.0.0-alpha",
      "1.0.0-alpha.1",
      "1.0.0-alpha.beta",
      "1.0.0-beta",
      "1.0.0-beta.2",
      "1.0.0-beta.11",
      "1.0.0-rc.1",
      "1.0.0",
    ];
    expect(order.toReversed().toSorted(compare)).toEqual(order);
    expect(compare("1.9.0", "1.10.0")).toBeLessThan(0);
  });

  it("rejects leading zeroes and missing parts", () => {
    expect(() => parse("01.2.3")).toThrow();
    expect(() => parse("1.2")).toThrow();
    expect(() => parse("1.0.0-alpha.01")).toThrow();
    expect(parse("1.0.0+build.7").prerelease).toEqual([]);
  });

  it("gives caret and tilde ranges npm's bounds", () => {
    expect(bounds("^1.2.3")).toEqual({ lower: "1.2.3", upper: "2.0.0" });
    expect(bounds("^0.2.3")).toEqual({ lower: "0.2.3", upper: "0.3.0" });
    expect(bounds("^0.0.4")).toEqual({ lower: "0.0.4", upper: "0.0.5" });
    expect(bounds("~1.2.3")).toEqual({ lower: "1.2.3", upper: "1.3.0" });
    expect(satisfies("2.0.0-rc.1", "^1.2.0")).toBe(false);
  });

  it("bumps the part the change calls for", () => {
    expect(next("1.3.1", "breaking")).toBe("2.0.0");
    expect(next("1.3.1", "feature")).toBe("1.4.0");
    expect(next("1.3.0", "fix")).toBe("1.3.1");
    expect(next("0.2.1", "breaking")).toBe("0.3.0");
  });

  it("picks the version npm installed in every recorded scenario", () => {
    const scenarios = [
      ["npm_mislabel", "published_mislabel"],
      ["npm_major", "published_major"],
      ["npm_repair", "published_repair"],
      ["npm_tilde", "published_mislabel"],
      ["npm_exact", "published_mislabel"],
      ["npm_zero", "published_zero"],
    ] as const;
    for (const [key, list] of scenarios) {
      const published = (results.get(list) ?? "").split(",");
      const range = field(key, "range") ?? "";
      expect(maxSatisfying(published, range), key).toBe(field(key, "installed"));
    }
  });
});
