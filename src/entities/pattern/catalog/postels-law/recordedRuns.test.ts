import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  WORLD_IDS,
  WORLD_KEYS,
} from "@/entities/pattern/catalog/postels-law/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/postels-law/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t") as [string, string]),
);
const value = (key: string): string => {
  const row = rows.get(key);
  if (row === undefined) throw new Error(`no row ${key}`);
  return row;
};
/** "a=1 b=2" fields of a row. */
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    value(key)
      .split(" ")
      .map((part) => part.split("=") as [string, string]),
  );
const numbers = (key: string) => value(key).split(",").map(Number);

describe("postels-law recorded runs match results.tsv", () => {
  it("records the date, versions and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.go);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(value("lab_deterministic")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    expect(value("kubeconform")).toBe(RECORDED.kubeconform);
  });

  it("copies the corpus run", () => {
    const { corpus } = RECORDED;
    expect(fields("corpus")).toEqual({
      seed: String(corpus.seed),
      size: String(corpus.size),
      p: corpus.p.toFixed(2),
    });
    expect(fields("corpus_counts")).toEqual({
      quirky: String(corpus.quirky),
      strict_ok: String(corpus.strictOk),
      lenient_ok: String(corpus.lenientOk),
    });
    expect(fields("corpus_by_mistake")).toEqual(
      Object.fromEntries(Object.entries(corpus.byMistake).map(([k, v]) => [k, String(v)])),
    );
    expect(fields("corpus_split").first_vs_last_disagree).toBe(String(corpus.disagree));
  });

  it("copies every world", () => {
    const w = RECORDED.world;
    expect(fields("world")).toEqual({
      seed: String(w.seed),
      generations: String(w.generations),
      start_senders: String(w.startSenders),
      senders_per_gen: String(w.sendersPerGen),
      receivers_per_gen: String(w.receiversPerGen),
      p: w.p.toFixed(2),
      sender_tests: String(w.senderTests),
      receiver_tests: String(w.receiverTests),
    });
    for (const id of WORLD_IDS) {
      const world = RECORDED.worlds[id];
      const key = `w/${WORLD_KEYS[id]}`;
      expect(numbers(`${key}/quirky`)).toEqual(world.quirky);
      expect(numbers(`${key}/new_tolerated`)).toEqual(world.newTolerated);
      const end = fields(`${key}/end`);
      expect(Number(end.senders)).toBe(world.senders);
      expect(Number(end.quirky)).toBe(world.quirky.at(-1));
      expect(Number(end.receivers)).toBe(world.receivers);
      expect(Number(end.strict_left)).toBe(world.strictLeft);
      const tighten = fields(`${key}/tighten`);
      expect(Number(tighten.breakage)).toBe(world.breakage);
      for (const [mistake, count] of Object.entries(world.breakageBy))
        expect(Number(tighten[mistake])).toBe(count);
      const seeds = fields(`${key}/seeds`);
      expect(Number(seeds.share_mean)).toBe(world.seedsShareMean);
      expect(Number(seeds.share_min)).toBe(world.seedsShareMin);
      expect(Number(seeds.share_max)).toBe(world.seedsShareMax);
    }
  });

  it("records that kubeconform caught the typo only in strict mode", () => {
    expect(value("kubeconform_strict_deployment")).toBe("exit=0 Valid=1 Invalid=0 Errors=0");
    expect(value("kubeconform_lenient_deployment")).toBe("exit=0 Valid=1 Invalid=0 Errors=0");
    expect(value("kubeconform_strict_typo")).toMatch(/^exit=1 .*'replica' not allowed$/);
    expect(value("kubeconform_lenient_typo")).toBe("exit=0 Valid=1 Invalid=0 Errors=0");
  });
});
