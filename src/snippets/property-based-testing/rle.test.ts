import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  decode,
  encode,
  fromRuns,
  roundtrips,
  splitCents,
  splitHolds,
} from "@/snippets/property-based-testing/rle";

// Vitest runs from site/; the recorded fast-check runs are copied next to it under evidence/.
const results = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/property-based-testing/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => [line.slice(0, line.indexOf("\t")), line.slice(line.indexOf("\t") + 1)]),
);

describe("property-based-testing rle.ts", () => {
  it("encodes and decodes the examples", () => {
    expect(encode("aaab")).toBe("3a1b");
    expect(decode("3a1b")).toBe("aaab");
    expect(encode("")).toBe("");
    expect(() => encode("a1")).toThrow(RangeError);
  });

  it("gives back the counterexamples fast-check shrank to, kept as examples", () => {
    // The recorded runs shrank the buggy decoder's failures to ten of one letter.
    expect(results.roundtrip_runs_buggy_shrunk).toContain('["aaaaaaaaaa"]');
    for (const text of ["aaaaaaaaaa", "bbbbbbbbbb", "cccccccccc"])
      expect(roundtrips(text)).toBe(true);
    expect(decode("12a")).toBe("a".repeat(12));
    // And the buggy split's to 1 cent in 2 shares, which Math.round made [1, 1].
    expect(results.split_buggy_shrunk).toContain("[1,2]x");
    expect(splitCents(1, 2)).toEqual([1, 0]);
  });

  it("roundtrips every text of a and b up to 12 letters", () => {
    for (let length = 0; length <= 12; length += 1)
      for (let bits = 0; bits < 2 ** length; bits += 1) {
        const text = [...Array(length).keys()].map((i) => ((bits >> i) & 1 ? "b" : "a")).join("");
        expect(roundtrips(text), text).toBe(true);
      }
  });

  it("builds texts from runs, as the run generator does", () => {
    expect(
      fromRuns([
        { char: "c", count: 12 },
        { char: "a", count: 1 },
      ]),
    ).toBe(`${"c".repeat(12)}a`);
    expect(roundtrips(fromRuns([{ char: "z", count: 120 }]))).toBe(true);
  });

  it("keeps the split invariants at the edges", () => {
    for (const [cents, n] of [
      [0, 1],
      [1, 2],
      [1, 100],
      [99, 100],
      [10_000_000, 3],
      [10_000_000, 100],
    ] as const)
      expect(splitHolds(cents, n), `${cents}/${n}`).toBe(true);
    expect(() => splitCents(5, 0)).toThrow(RangeError);
  });

  it("passed every pinned fast-check seed after the fix", () => {
    for (const key of ["roundtrip_plain_fixed", "roundtrip_runs_fixed", "split_fixed"])
      expect(results[key], key).toContain("seeds=100 num_runs=100 failed_seeds=0");
  });
});
