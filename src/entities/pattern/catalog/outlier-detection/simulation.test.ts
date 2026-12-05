import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/outlier-detection/recordedRuns";
import {
  after,
  B,
  BACKOFF_UNTIL,
  caseOf,
  COUNT_UNTIL,
  ejectedHostsAt,
  ejections,
  failedAfter,
  HOSTS,
  outcomeOf,
  replay,
  SCENE_IDS,
  towardB,
  type CaseId,
} from "@/entities/pattern/catalog/outlier-detection/simulation";

/** Every case but consec-uneject, whose unejections come from health checks the log lacks. */
const replayed: CaseId[] = [
  "gray-none",
  "consec",
  "partial-consec",
  "partial-pct",
  "slow-consec",
  "cap-default",
  "shared-down",
];

/** The best fitting sweep phase: the one whose events land closest to what Envoy showed. */
function fit(id: CaseId) {
  const rc = caseOf(RECORDED, id);
  const envoy = rc.flags.filter((flag) => flag[0] >= 0);
  let best = { phase: 0, error: Infinity };
  for (let phase = 0; phase < 1_000; phase += 10) {
    const events = replay(rc, phase);
    if (events.length !== envoy.length) continue;
    if (events.some((event, i) => event.ejected !== (envoy[i]?.[2] === 0))) continue;
    if (events.some((event, i) => HOSTS.indexOf(event.host as never) !== envoy[i]?.[1])) continue;
    const error = Math.max(
      0,
      ...events.map((event, i) => Math.abs((envoy[i]?.[0] ?? 0) - event.at)),
    );
    if (error < best.error) best = { phase, error };
  }
  return best;
}

describe("outlier detection recorded runs", () => {
  it("sends 50 requests a second for 8 s after every fault", () => {
    for (const id of replayed.filter((id) => id !== "consec"))
      expect(after(caseOf(RECORDED, id)).length).toBeGreaterThanOrEqual(399);
    expect(after(caseOf(RECORDED, "consec"), BACKOFF_UNTIL).length).toBeGreaterThan(1_190);
  });

  it("matches Envoy with the entry's detector within one poll", () => {
    for (const id of replayed) expect(fit(id).error, id).toBeLessThan(120);
  });

  it("keeps a gray host in without outlier detection", () => {
    const rc = caseOf(RECORDED, "gray-none");
    expect(ejections(rc, B)).toHaveLength(0);
    expect(failedAfter(rc, COUNT_UNTIL).every((r) => r[1] === B)).toBe(true);
  });

  it("lets passing health checks uneject b unless told not to", () => {
    const flapping = ejections(caseOf(RECORDED, "consec-uneject"), B, COUNT_UNTIL);
    expect(flapping.length).toBeGreaterThan(3);
    for (const window of flapping) expect(window.to - window.from).toBeLessThan(1_000);
    const held = ejections(caseOf(RECORDED, "consec"), B)[0];
    expect((held?.to ?? 0) - (held?.from ?? 0)).toBeGreaterThanOrEqual(2_000);
  });

  it("ejects a still broken host for longer each time", () => {
    const lengths = ejections(caseOf(RECORDED, "consec"), B, BACKOFF_UNTIL).map(
      (w) => w.to - w.from,
    );
    expect(lengths).toHaveLength(4);
    lengths.forEach((length, i) => {
      expect(length).toBeGreaterThanOrEqual(2_000 * (i + 1));
      expect(length).toBeLessThan(2_000 * (i + 1) + 1_000);
    });
  });

  it("catches an intermittent host only by its failure percentage", () => {
    expect(ejections(caseOf(RECORDED, "partial-consec"), B)).toHaveLength(0);
    expect(ejections(caseOf(RECORDED, "partial-pct"), B).length).toBeGreaterThan(0);
  });

  it("counts timeouts of a slow host against it", () => {
    const rc = caseOf(RECORDED, "slow-consec");
    expect(towardB(rc).filter((r) => r[0] >= 0 && r[2] === 504).length).toBeGreaterThan(0);
    expect(ejections(rc, B)[0]?.from).toBeLessThan(1_500);
  });

  it("ejects nobody at the default cap and one host at a time at 20%", () => {
    const cap = caseOf(RECORDED, "cap-default");
    expect(HOSTS.every((_, host) => ejections(cap, host).length === 0)).toBe(true);
    const shared = caseOf(RECORDED, "shared-down");
    for (const flag of shared.flags) expect(ejectedHostsAt(shared, flag[0])).toBeLessThanOrEqual(1);
    expect(failedAfter(shared, COUNT_UNTIL)).toHaveLength(after(shared, COUNT_UNTIL).length);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).toEqual([
      "missed",
      "ejected",
      "growing",
      "ejected-by-share",
      "capped",
    ]);
  });
});
