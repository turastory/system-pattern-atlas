import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/property-based-testing/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/property-based-testing/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => [line.slice(0, line.indexOf("\t")), line.slice(line.indexOf("\t") + 1)]),
);
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]),
  );
const json = (value: unknown) => JSON.stringify(value);

describe("property-based-testing recorded runs match results.tsv", () => {
  it("records the date, versions and passing checks", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.node).toBe(RECORDED.node);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.fast_check).toBe(RECORDED.fastCheck);
    expect(meta.vitest).toBe(RECORDED.vitest);
    expect(meta.rapid).toBe(RECORDED.rapid);
    expect(meta.go_test).toBe("PASS");
    expect(meta.snippet_go_test).toBe("PASS");
    expect(meta.snippet_go_nightly).toBe(RECORDED.workflow.nightly);
    expect(meta.actionlint).toBe(RECORDED.workflow.actionlint);
  });

  it("records the example tests passing on the buggy code", () => {
    expect(fields("examples_buggy")).toEqual({
      tests: String(RECORDED.examples.tests),
      pass: String(RECORDED.examples.pass),
    });
  });

  it("records the fast-check roundtrip runs per generator", () => {
    const { roundtrip } = RECORDED;
    expect(fields("roundtrip_plain_buggy").failed_seeds).toBe(String(roundtrip.plain.failedSeeds));
    const { medium, runs } = roundtrip;
    expect(fields("roundtrip_medium_buggy")).toMatchObject({
      seeds: String(roundtrip.seeds),
      num_runs: String(roundtrip.numRuns),
      failed_seeds: String(medium.failedSeeds),
      runs_to_fail_median: String(medium.runsToFailMedian),
      runs_to_fail_min: String(medium.runsToFailMin),
      runs_to_fail_max: String(medium.runsToFailMax),
    });
    expect(meta.roundtrip_medium_buggy_seeds).toBe(medium.seedsThatFailed.join(","));
    expect(fields("roundtrip_medium_buggy_first")).toEqual({
      seed: String(medium.firstSeed),
      raw: json([medium.firstRaw]),
      shrunk: json([medium.firstShrunk]),
      runs: String(medium.firstRuns),
      shrinks: String(medium.firstShrinks),
    });
    expect(fields("roundtrip_runs_buggy")).toMatchObject({
      failed_seeds: String(runs.failedSeeds),
      runs_to_fail_median: String(runs.runsToFailMedian),
      runs_to_fail_max: String(runs.runsToFailMax),
      shrinks_median: String(runs.shrinksMedian),
      raw_len_median: String(runs.rawLenMedian),
    });
    expect(fields("roundtrip_runs_buggy_first")).toMatchObject({
      seed: "1",
      raw: json([runs.firstRaw]),
      shrunk: json([runs.firstShrunk]),
      shrinks: String(runs.firstShrinks),
    });
    expect(meta.roundtrip_runs_buggy_shrunk).toBe(
      `distinct=2 top=["aaaaaaaaaa"]x${runs.shrunkToA};["bbbbbbbbbb"]x${runs.shrunkToB}`,
    );
    for (const key of ["plain", "medium", "runs"])
      expect(fields(`roundtrip_${key}_fixed`).failed_seeds).toBe(
        String(roundtrip.fixedFailedSeeds),
      );
  });

  it("records the split runs, the replay and the unpinned seeds", () => {
    const { split, replay, unpinned } = RECORDED;
    expect(fields("split_buggy")).toMatchObject({
      failed_seeds: String(split.failedSeeds),
      shrinks_median: String(split.shrinksMedian),
    });
    expect(meta.split_buggy_shrunk).toMatch(
      new RegExp(`^distinct=${split.distinct} top=\\[1,2\\]x${split.shrunkToOneInTwo};`),
    );
    expect(fields("split_buggy_first")).toMatchObject({
      raw: json(split.firstRaw),
      shrunk: json(split.firstShrunk),
      shrinks: String(split.firstShrinks),
    });
    expect(fields("split_fixed").failed_seeds).toBe(String(split.fixedFailedSeeds));
    expect(fields("replay")).toEqual({
      seed: String(replay.seed),
      path: replay.path,
      failed: "true",
      num_runs: String(replay.numRuns),
      counterexample: json([replay.counterexample]),
    });
    expect(fields("unpinned")).toEqual({
      runs: String(unpinned.runs),
      distinct_seeds: String(unpinned.distinctSeeds),
    });
    expect(meta.time_examples_ms).toBe(RECORDED.timeMs.examples.toFixed(3));
    expect(meta.time_roundtrip_runs_fixed_ms).toBe(RECORDED.timeMs.roundtrip.toFixed(3));
    expect(meta.time_split_fixed_ms).toBe(RECORDED.timeMs.split.toFixed(3));
  });

  it("records testing/quick and rapid", () => {
    const { quick } = RECORDED;
    expect(fields("quick_roundtrip_plain")).toMatchObject({
      failed_seeds: String(quick.plain.failedSeeds),
      count_median: String(quick.plain.countMedian),
      len_median: String(quick.plain.lenMedian),
      len_min: String(quick.plain.lenMin),
    });
    expect(fields("quick_roundtrip_runs")).toMatchObject({
      failed_seeds: String(quick.runs.failedSeeds),
      count_median: String(quick.runs.countMedian),
      len_median: String(quick.runs.lenMedian),
      len_min: String(quick.runs.lenMin),
    });
    expect(fields("quick_split")).toMatchObject({
      failed_seeds: String(quick.split.failedSeeds),
      cents_median: String(quick.split.centsMedian),
    });
    expect(fields("rapid_RoundtripRuns")).toMatchObject({
      seeds: String(RECORDED.rapidRuns.seeds),
      failed_seeds: String(RECORDED.rapidRuns.failedSeeds),
      shrunk: `roundtrip_"${RECORDED.rapidRuns.shrunk}"x${RECORDED.rapidRuns.seeds}`,
    });
    expect(fields("rapid_RoundtripPlain").failed_seeds).toBe(
      String(RECORDED.rapidPlain.failedSeeds),
    );
    expect(fields("rapid_Split")).toMatchObject({
      failed_seeds: String(RECORDED.rapidSplit.failedSeeds),
      shrunk: `${RECORDED.rapidSplit.shrunk.replaceAll(" ", "_")}x${RECORDED.rapidSplit.seeds}`,
    });
  });
});
