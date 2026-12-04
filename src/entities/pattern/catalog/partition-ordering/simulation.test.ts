import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  partitionsByKey,
  ROUND_ROBIN,
  runScenario,
  snapshotAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/partition-ordering/simulation";
import { labelOf } from "@/entities/pattern/catalog/partition-ordering/stage";

/** The run research/verify/partition-ordering/run.sh recorded on Kafka 4.1.1. */
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/partition-ordering/results.tsv"),
  "utf8",
)
  .trimEnd()
  .split("\n")
  .map((line) => line.split("\t"));
const recorded = (scenario: string, item: string) =>
  rows.find(([s, i]) => s === scenario && i === item)?.[2];

describe("partition ordering model", () => {
  it("puts each key on the partition Kafka 4.1.1 did, before and after growing", () => {
    const trace = runScenario({
      ...DEFAULT_PARAMS,
      growAt: 12,
      growTo: 4,
      workload: [...ROUND_ROBIN, ...["A", "D", "F", "N"].map((key) => ({ key, seq: 4 }))],
    });
    const byKey = partitionsByKey(trace);
    for (const key of ["A", "D", "F", "N"]) {
      const [before, after] = (recorded("repartition", `partition:${key}`) ?? "").split(">");
      const used = byKey.get(key) ?? [];
      expect(String(used[0])).toBe(before);
      expect(String(used.at(-1))).toBe(after);
    }
  });

  it("writes each partition in offset order, one consumer per partition", () => {
    const trace = runScenario(DEFAULT_PARAMS);
    for (let p = 0; p < trace.partitions; p += 1) {
      const offsets = trace.processed.filter((item) => item.partition === p).map((i) => i.offset);
      expect(offsets).toEqual(offsets.toSorted((a, b) => a - b));
    }
  });

  it("is deterministic", () => {
    expect(runScenario(DEFAULT_PARAMS)).toEqual(runScenario(DEFAULT_PARAMS));
  });

  it("shows a failed send dropping and the record landing later", () => {
    const trace = runScenario({ ...DEFAULT_PARAMS, failedSend: 0, isIdempotent: false });
    const sends = trace.sends.filter((send) => send.index === 0);
    expect(sends.map((send) => send.failed)).toEqual([true, false]);
    expect(
      trace.appended
        .filter((r) => r.partition === 1)
        .map(labelOf)
        .slice(0, 2),
    ).toEqual(["A2", "A1"]);
    // Dropped half way, it stays until the resend leaves.
    expect(snapshotAt(trace, 600).flying.some((send) => send.failed)).toBe(true);
    expect(snapshotAt(trace, 950).flying.some((send) => send.failed)).toBe(false);
  });

  it("loops the thumbnail inside its period", () => {
    for (const params of [THUMBNAIL_SCENARIO.none, THUMBNAIL_SCENARIO.keyed])
      expect(runScenario(params).endsAt).toBeLessThanOrEqual(THUMBNAIL_SCENARIO.stillAtMs);
  });
});
