import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/byzantine-generals/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/byzantine-generals/results.tsv"), "utf8")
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

describe("byzantine-generals recorded runs match results.tsv", () => {
  it("records the date, versions and passing, repeatable runs", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.cometbft).toBe(RECORDED.cometbft);
    expect(meta.lab_test).toBe("PASS");
    expect(meta.lab_same_on_cpu4).toBe("true");
    expect(meta.lab_deterministic).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.snippet_go_test).toBe("count=10 cpu=1,2,4 PASS");
  });

  it("records OM(1) against every traitor strategy", () => {
    for (const row of RECORDED.om1)
      expect(fields(`om1_n${row.n}_all`)).toEqual({
        strategies: String(row.strategies),
        broken: String(row.broken),
        ic1_broken: String(row.ic1Broken),
        ic2_broken: String(row.ic2Broken),
      });
  });

  it("records the one-round rule search", () => {
    for (const [name, row] of Object.entries(RECORDED.oneRound))
      expect(fields(`one_round_rules_${name}`)).toMatchObject({
        strategies: String(row.strategies),
        rule_pairs: String(row.pairs),
        passing: String(row.passing),
      });
  });

  it("records SM(1), sampled OM(2) and message counts", () => {
    for (const row of RECORDED.sm1)
      expect(fields(`sm1_n${row.n}_all`)).toMatchObject({
        strategies: String(row.strategies),
        broken: String(row.broken),
      });
    const keys = ["om2_n7_sampled_commander_and_lieutenant", "om2_n7_sampled_two_lieutenants"];
    RECORDED.om2Sampled.forEach((row, i) =>
      expect(fields(keys[i] ?? "")).toMatchObject({
        strategies: String(row.strategies),
        broken: String(row.broken),
        slots: String(row.slots),
      }),
    );
    for (const row of RECORDED.messages)
      expect(fields(`messages_om${row.m}_n${row.n}`)).toEqual({
        measured: String(row.measured),
        formula: String(row.measured),
        last_round: String(row.lastRound),
      });
    for (const row of RECORDED.smMessages)
      expect(meta[`messages_sm1_n${row.n}`]).toBe(`measured=${row.measured}`);
  });

  it("records what CometBFT did with genesis.json", () => {
    const c = RECORDED.comet;
    expect(fields("comet_genesis")).toMatchObject({
      valid: "true",
      validators: String(c.validators),
      total_power: String(c.totalPower),
      needed_over: String(c.neededOver),
    });
    c.prevotes.forEach((row, i) =>
      expect(meta[`comet_prevotes_${i + 1}`]).toBe(
        `power=${row.power} two_thirds_majority=${row.majority}`,
      ),
    );
    expect(fields("comet_equivocation").conflicting_votes_error).toBe(
      String(c.equivocationDetected),
    );
    for (const name of c.broken) expect(fields(`comet_${name}`).valid, name).toBe("false");
  });
});
