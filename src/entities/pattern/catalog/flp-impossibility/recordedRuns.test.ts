import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/flp-impossibility/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/flp-impossibility/results.tsv"), "utf8")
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

describe("flp-impossibility recorded runs match results.tsv", () => {
  it("records the date, versions and passing, repeatable runs", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.etcd).toBe(RECORDED.etcd);
    expect(meta.lab_test).toBe("PASS");
    expect(meta.lab_same_on_cpu4).toBe("true");
    expect(meta.lab_deterministic).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.snippet_go_test).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.model).toContain(`inputs=${RECORDED.inputs.join(",")}`);
  });

  it.each(RECORDED.explore.map((row) => [row.rounds, row] as const))(
    "records the exploration of %d rounds",
    (rounds, row) => {
      const f = fields(`explore_coordinator_crash_true_r${rounds}`);
      expect(f.states).toBe(String(row.states));
      expect(f.bivalent).toBe(String(row.bivalent));
      expect(f.undecided_ends).toBe(String(row.undecidedEnds));
      expect(f.longest_undecided).toBe(String(row.longestUndecided));
      expect(f.agreement_broken).toBe("0");
    },
  );

  it("records the initial valences and the bivalent schedule", () => {
    expect(meta.initial_valence_coordinator_r3).toBe(
      RECORDED.initialValence.map(([inputs, v]) => `${inputs}:${v}`).join(","),
    );
    const k = RECORDED.keepBivalent;
    expect(fields("keep_bivalent")).toMatchObject({
      steps: String(k.steps),
      rounds: String(k.rounds),
      all_bivalent: "true",
      decided: "false",
      crashes: String(k.crashes),
      max_wait: String(k.maxWait),
    });
    expect(meta.keep_bivalent_first_18).toBe(k.first.map(([p, f]) => `p${p}:${f}`).join(","));
  });

  it("records the timely runs", () => {
    const pairs = [
      ["after_gst_keep_crash_false", RECORDED.afterGst.keep],
      ["after_gst_coordinator_crash_false", RECORDED.afterGst.coordinator],
      ["after_gst_keep_crash_true", RECORDED.afterGst.keepCrash],
      ["after_gst_coordinator_crash_true", RECORDED.afterGst.coordinatorCrash],
    ] as const;
    for (const [key, row] of pairs) {
      expect(fields(key).longest_undecided, key).toBe(String(row.longestUndecided));
      expect(fields(key).undecided_ends, key).toBe(String(row.undecidedEnds));
    }
    const t = RECORDED.timelyP2Crashed;
    expect(fields("timely_p2_crashed_keep")).toMatchObject({
      root_valence: String(t.keep.rootValence),
      undecided_ends: String(t.keep.undecidedEnds),
    });
    expect(fields("timely_p2_crashed_coordinator")).toMatchObject({
      root_valence: String(t.coordinator.rootValence),
      undecided_ends: String(t.coordinator.undecidedEnds),
      longest_undecided: String(t.coordinator.longestUndecided),
    });
  });

  it("records the coin runs", () => {
    const c = RECORDED.coin;
    expect(fields("coin_split")).toMatchObject({
      seeds: String(c.seeds),
      undecided: String(c.undecided),
      agreement_broken: "0",
      mean_rounds: c.mean.toFixed(3),
      p50: String(c.p50),
      p90: String(c.p90),
      p99: String(c.p99),
      max: String(c.max),
    });
    expect(meta.coin_split_hist).toBe(c.hist.map(([r, n]) => `${r}:${n}`).join(","));
    expect(c.hist.reduce((sum, [, n]) => sum + n, 0)).toBe(c.seeds);
    expect(fields("keep_split")).toMatchObject({
      rounds: String(RECORDED.keepSplit.rounds),
      decided: "false",
    });
  });

  it("records what etcd said about the config", () => {
    const e = RECORDED.etcdConfig;
    expect(meta.etcd_snippet).toBe(
      `valid=true heartbeat_ms=${e.snippet.heartbeatMs} election_ms=${e.snippet.electionMs}`,
    );
    for (const b of e.broken) expect(fields(`etcd_${b.name}`).valid, b.name).toBe(String(b.valid));
  });
});
