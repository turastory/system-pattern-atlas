import { describe, expect, it } from "vitest";

import {
  EXPIRY_RUN,
  INTERVAL_RUNS,
  keepalives,
  nodeLeaseSeconds,
  nodeRenewals,
  recorded,
  runTimeAt,
  SCENES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/lease/simulation";

describe("lease scenes from the recorded runs", () => {
  it("raises a TTL below the minimum to 2 s", () => {
    expect(recorded("min-ttl", "granted_ttl", { value: "2" }).note).toBe("requested 1 s");
  });

  it("deletes the key about a TTL after the last renewal", () => {
    for (const ttl of [2, 5])
      for (const k of [1, 2, 3]) {
        const after = Number(recorded(`expiry/ttl${ttl}/${k}`, "expired_after_ms").value);
        // At least the TTL, at most the TTL plus etcd's 500 ms expiry check.
        expect(after).toBeGreaterThanOrEqual(ttl * 1000);
        expect(after).toBeLessThan(ttl * 1000 + 500);
      }
    const scene = SCENES.expiry;
    expect(scene.ops).toHaveLength(3);
    expect(keepalives(EXPIRY_RUN).every((op) => op.ok)).toBe(true);
  });

  it("keeps the lease through a 1.5 s stall only with the short interval", () => {
    expect(recorded(INTERVAL_RUNS[0], "outcome").value).toBe("kept");
    expect(recorded(INTERVAL_RUNS[1], "outcome").value).toBe("lost");
    const held = keepalives(INTERVAL_RUNS[1]).find((op) => !op.ok)!;
    const stall = recorded(INTERVAL_RUNS[1], "event", { value: "stall" }).tMs;
    const resume = recorded(INTERVAL_RUNS[1], "event", { value: "resume" }).tMs;
    expect(held.from).toBeGreaterThan(stall);
    expect(held.to).toBeGreaterThanOrEqual(resume);
    expect(SCENES.interval.flags).toEqual([{ lane: INTERVAL_RUNS[1], at: held.to, id: "gone" }]);
  });

  it("overlaps holders when A counts from the late reply", () => {
    const scene = SCENES.recv;
    const stale = scene.bands.find((band) => band.kind === "stale")!;
    const acquired = recorded("stepdown/recv", "acquired", { node: "B" }).tMs;
    expect(stale.to).toBeGreaterThan(acquired);
    expect(Number(recorded("stepdown/recv", "overlap_ms").value)).toBeGreaterThan(500);
    const lastReply = recorded("stepdown/recv", "last_reply").tMs;
    expect(stale.to - lastReply).toBeGreaterThanOrEqual(3000);
  });

  it("stops A before the expiry when it counts from the send time", () => {
    const scene = SCENES.send;
    expect(scene.bands.some((band) => band.kind === "stale")).toBe(false);
    const stopped = recorded("stepdown/send", "stopped", { node: "A" }).tMs;
    const deleted = recorded("stepdown/send", "key_deleted").tMs;
    const acquired = recorded("stepdown/send", "acquired", { node: "B" }).tMs;
    expect(stopped).toBeLessThan(deleted);
    expect(deleted).toBeLessThanOrEqual(acquired);
    expect(Number(recorded("stepdown/send", "overlap_ms").value)).toBe(0);
  });

  it("renews the node Lease about every 10 s with a 40 s duration", () => {
    const renewals = nodeRenewals();
    expect(renewals.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < renewals.length; i++) {
      const gap = renewals[i]!.renewTime - renewals[i - 1]!.renewTime;
      expect(gap).toBeGreaterThan(9_000);
      expect(gap).toBeLessThan(11_000);
    }
    expect(nodeLeaseSeconds()).toBe(40);
  });

  it("loops the thumbnail on the send-time run and holds the end", () => {
    expect(THUMBNAIL_SCENE).toBe("send");
    const scene = SCENES[THUMBNAIL_SCENE];
    expect(runTimeAt(scene, 0, THUMBNAIL_SCENARIO.playMs)).toBe(scene.startMs);
    expect(runTimeAt(scene, THUMBNAIL_SCENARIO.stillAtMs, THUMBNAIL_SCENARIO.playMs)).toBe(
      scene.endMs,
    );
  });
});
