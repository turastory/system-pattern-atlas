import { describe, expect, it } from "vitest";

import {
  firstLeader,
  handoverMs,
  nextLeader,
  recorded,
  resignHandoverMs,
  runRows,
  runTimeAt,
  SCENES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  TTL_RUNS,
} from "@/entities/pattern/catalog/leader-election/simulation";

describe("leader-election scenes from the recorded runs", () => {
  it("leaves the slot to a dead leader when the key has no lease", () => {
    const scene = SCENES.plain;
    expect(nextLeader("plain")).toBeUndefined();
    expect(recorded("plain", "key_le-plain").value).toBe(firstLeader("plain").node);
    expect(scene.gap?.to).toBe(scene.endMs);
    expect(scene.gap!.to - scene.gap!.from).toBeGreaterThanOrEqual(8000);
  });

  it("elects the next candidate once the dead leader's lease runs out", () => {
    const scene = SCENES.lease;
    const ttlMs = Number(recorded("kill/ttl5/1", "lease_ttl").value) * 1000;
    expect(scene.gap!.to - scene.gap!.from).toBe(handoverMs("kill/ttl5/1"));
    expect(handoverMs("kill/ttl5/1")).toBeLessThanOrEqual(ttlMs + 500);
    // Work goes on only on the new leader after the gap.
    const after = scene.ticks.filter((tick) => tick.at > 0);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((tick) => tick.lane === nextLeader("kill/ttl5/1")!.node)).toBe(true);
    expect(after.every((tick) => tick.at >= scene.gap!.to)).toBe(true);
  });

  it("grows the gap with the lease length", () => {
    const gaps = TTL_RUNS.map(handoverMs);
    expect(gaps[0]).toBeLessThan(gaps[1]!);
    expect(gaps[1]).toBeLessThan(gaps[2]!);
    for (const run of TTL_RUNS) {
      const ttlMs = Number(recorded(run, "lease_ttl").value) * 1000;
      // The last keepalive before the kill was at most ttl/3 earlier, and etcd checks expiry every
      // 500 ms: the gap lies between 2/3 of the TTL and the TTL plus that check.
      expect(handoverMs(run)).toBeGreaterThan((ttlMs * 2) / 3 - 600);
      expect(handoverMs(run)).toBeLessThanOrEqual(ttlMs + 500);
    }
    // Every repetition lands close to the first.
    for (const ttl of [2, 5, 10]) {
      const all = [1, 2, 3].map((k) => handoverMs(`kill/ttl${ttl}/${k}`));
      expect(Math.max(...all) - Math.min(...all)).toBeLessThan(600);
    }
  });

  it("hands over within milliseconds when the leader resigns", () => {
    expect(handoverMs("resign")).toBeLessThan(50);
    // The resigning and the next leader stamp their rows with the same container clock.
    expect(resignHandoverMs()).toBeLessThanOrEqual(5);
    expect(SCENES.resign.marks[0]!.values).toEqual([String(resignHandoverMs())]);
  });

  it("makes a resumed leader step down on its first keepalive", () => {
    const stepDown = recorded("pause", "step_down");
    const resumed = recorded("pause", "event", { value: "resumed" }).tMs;
    expect(stepDown.value).toBe("lease gone");
    expect(Math.abs(stepDown.tMs - resumed)).toBeLessThan(100);
    // It did no work between the stop and the step-down.
    const oldWork = runRows("pause").filter(
      (row) => row.metric === "work" && row.node === stepDown.node && row.tMs > 0,
    );
    expect(oldWork).toHaveLength(0);
    expect(nextLeader("pause")!.tMs).toBeLessThan(resumed);
  });

  it("keeps a resumed client-go leader's callback running until renewDeadline", () => {
    const scene = SCENES.kube;
    const stale = scene.bands.find((band) => band.kind === "stale")!;
    const resumed = recorded("k8s-pause", "event", { value: "resumed" }).tMs;
    const notLeader = scene.flags.find((flag) => flag.id === "notLeader")!.at;
    expect(notLeader - resumed).toBeLessThan(200);
    // OnStoppedLeading ran about renewDeadline (10 s) after the resume.
    expect(stale.to - resumed).toBeGreaterThan(9_500);
    expect(stale.to - resumed).toBeLessThan(10_500);
    expect(scene.gap!.to).toBeLessThan(resumed);
    expect(recorded("k8s-pause", "spec", { node: "lease" }).value).toBe("leaseDurationSeconds 15");
  });

  it("loops the thumbnail on the 5 s lease run and holds the end", () => {
    expect(THUMBNAIL_SCENE).toBe("lease");
    const scene = SCENES[THUMBNAIL_SCENE];
    expect(runTimeAt(scene, 0, THUMBNAIL_SCENARIO.playMs)).toBe(scene.startMs);
    expect(runTimeAt(scene, THUMBNAIL_SCENARIO.stillAtMs, THUMBNAIL_SCENARIO.playMs)).toBe(
      scene.endMs,
    );
  });
});
