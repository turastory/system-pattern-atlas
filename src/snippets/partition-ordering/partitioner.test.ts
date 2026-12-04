import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  admit,
  murmur2,
  partitionForKey,
  type KeyedEvent,
  type Verdict,
} from "@/snippets/partition-ordering/partitioner";

/*
 * research/verify/partition-ordering/run.sh produced records on a Kafka 4.1.1 broker with the Java
 * console producer and recorded where each key landed (results.tsv, copied to evidence/). These
 * tests check this partitioner against that record.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/partition-ordering/results.tsv");
const rows = readFileSync(RESULTS, "utf8")
  .trimEnd()
  .split("\n")
  .slice(1)
  .map((line) => line.split("\t") as [string, string, string]);

describe("partitionForKey", () => {
  it("puts all 26 letter keys where Kafka 4.1.1 did, with 3 and then 4 partitions", () => {
    const letters = rows.filter(
      ([scenario, item]) => scenario === "letters" && /^[A-Z]$/.test(item),
    );
    expect(letters).toHaveLength(26);
    for (const [, key, recorded] of letters) {
      expect(`${partitionForKey(key, 3)}>${partitionForKey(key, 4)}`).toBe(recorded);
    }
  });

  it("agrees with the recorded order keys A, D, F and N", () => {
    for (const key of ["A", "D", "F", "N"]) {
      const before = rows.find(([s, i]) => s === "keyed" && i === `partition:${key}`)?.[2];
      expect(String(partitionForKey(key, 3))).toBe(before);
    }
  });

  it("matches the murmur2 cases in Kafka's own UtilsTest", () => {
    // apache/kafka 4.1, clients/src/test/java/org/apache/kafka/common/utils/UtilsTest.java
    const cases: readonly (readonly [string, number])[] = [
      ["21", -973_932_308],
      ["foobar", -790_332_482],
      ["a-little-bit-long-string", -985_981_536],
      ["a-little-bit-longer-string", -1_486_304_829],
      ["lkjh234lh9fiuh90y23oiuhsafujhadof229phr9h19h89h8", -58_897_971],
      ["abc", 479_470_107],
    ];
    for (const [text, hash] of cases) expect(murmur2(new TextEncoder().encode(text))).toBe(hash);
  });

  it("rejects a partition count that is not a positive integer", () => {
    expect(() => partitionForKey("A", 0)).toThrow(RangeError);
  });
});

describe("admit", () => {
  const run = (events: readonly KeyedEvent[]) => {
    let applied: ReadonlyMap<string, number> = new Map();
    const verdicts: Verdict[] = [];
    for (const event of events) {
      const next = admit(applied, event);
      verdicts.push(next.verdict);
      applied = next.applied;
    }
    return verdicts;
  };

  it("applies each key's events in order while keys interleave", () => {
    expect(
      run([
        { key: "A", seq: 1 },
        { key: "D", seq: 1 },
        { key: "A", seq: 2 },
        { key: "D", seq: 2 },
      ]),
    ).toEqual(["apply", "apply", "apply", "apply"]);
  });

  it("holds an event that arrives before an earlier one of its key, skips a repeat", () => {
    expect(
      run([
        { key: "A", seq: 1 },
        { key: "A", seq: 3 },
        { key: "A", seq: 2 },
        { key: "A", seq: 2 },
      ]),
    ).toEqual(["apply", "early", "apply", "duplicate"]);
  });
});
