import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/canary-release/nginx.conf?raw";
import {
  murmurHash2,
  splitClients,
  variantOf,
  withCanaryShare,
} from "@/snippets/canary-release/split";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const parity = readFileSync(
  resolve(process.cwd(), "evidence/verify/canary-release/results.tsv"),
  "utf8",
)
  .split("\n")
  .map((line) => line.split("\t"))
  .find((cells) => cells[0] === "cr/parity" && cells[6] === "canary_users")![7]!
  .split(",");

describe("canary-release split", () => {
  it("hashes like nginx's ngx_murmur_hash2", () => {
    // Reference values from the C function in nginx src/core/ngx_murmurhash.c, compiled as is.
    expect(murmurHash2("")).toBe(0);
    expect(murmurHash2("u1")).toBe(3_808_749_165);
    expect(murmurHash2("u22")).toBe(607_858_862);
    expect(murmurHash2("u333")).toBe(3_336_376_494);
    expect(murmurHash2("u4444")).toBe(3_161_053_766);
    expect(murmurHash2("日本")).toBe(1_524_209_826);
  });

  it("picks exactly the users nginx sent to the canary in the recorded run", () => {
    const ours: string[] = [];
    for (let i = 1; i <= 2000; i++) if (variantOf(`u${i}`, 5) === "canary") ours.push(`u${i}`);
    expect(ours).toEqual(parity);
  });

  it("keeps a user on one version and grows the canary by adding users", () => {
    for (let i = 1; i <= 500; i++) {
      const user = `u${i}`;
      expect(variantOf(user, 5)).toBe(variantOf(user, 5));
      if (variantOf(user, 1) === "canary") expect(variantOf(user, 5)).toBe("canary");
    }
    expect(variantOf("u1", 0)).toBe("stable");
  });

  it("covers the rest with * and rejects more than 100%", () => {
    expect(splitClients("x", [{ percent: "*", value: "all" }])).toBe("all");
    expect(() =>
      splitClients("x", [
        { percent: 60, value: "a" },
        { percent: 50, value: "b" },
      ]),
    ).toThrow(/greater than 100%/);
  });

  it("renders a share, a rollback without the canary line, and everyone", () => {
    expect(withCanaryShare(conf, 25)).toContain("    25% canary;\n    * stable;");
    const rollback = withCanaryShare(conf, 0);
    expect(rollback).not.toMatch(/% canary;/);
    expect(rollback).toContain("* stable;");
    expect(withCanaryShare(conf, 100)).toContain("* canary;");
  });
});
