import { describe, expect, it } from "vitest";

import {
  demotedAt,
  lockWrite,
  phaseAt,
  promoted,
  recorded,
  refusal,
  runTimeAt,
  SCENES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/split-brain/simulation";

const okTicks = (id: keyof typeof SCENES, lane: string) =>
  SCENES[id].ticks.filter((tick) => tick.lane === lane && tick.tone === "on");

describe("split-brain scenes from the recorded runs", () => {
  it("has two masters taking writes during the cut", () => {
    const scene = SCENES.split;
    const [oldMaster, , newMaster] = scene.bands;
    expect(oldMaster?.kind).toBe("master");
    expect(newMaster?.kind).toBe("master");
    // Both masters are up at the same time, and both take writes then.
    expect(newMaster!.from).toBeLessThan(oldMaster!.to);
    const overlap = (lane: string) =>
      okTicks("split", lane).filter((tick) => tick.at > newMaster!.from).length;
    expect(overlap("old")).toBeGreaterThan(20);
    expect(overlap("new")).toBeGreaterThan(20);
    expect(scene.lost).toBeUndefined();
  });

  it("drops every write the old master acknowledged once it rejoins", () => {
    const scene = SCENES.merge;
    expect(promoted("redis-unguarded").node).toBe("sb-r3");
    expect(scene.lost).toEqual({ lane: "old", at: demotedAt("redis-unguarded") });
    expect(okTicks("merge", "old")).toHaveLength(55);
    const [c1, c2] = scene.marks;
    expect(c1?.values).toEqual(["55", "0"]);
    expect(c2?.values).toEqual(["43", "43"]);
    expect(scene.healAt).toBeLessThan(scene.lost!.at);
  });

  it("with min-replicas-to-write the old master refuses late and still loses what it took", () => {
    const scene = SCENES.minReplicas;
    const refused = scene.ticks.filter((tick) => tick.lane === "old" && tick.tone === "fail");
    expect(refused[0]?.label).toBe("NOREPLICAS");
    expect(refused.slice(1).every((tick) => tick.label === undefined)).toBe(true);
    const cut = recorded("redis-min-replicas", "event", { value: "cut off" }).tMs;
    expect(refused[0]!.at - cut).toBeGreaterThan(10_000);
    // Every acknowledged write came before the first refusal.
    expect(okTicks("minReplicas", "old").every((tick) => tick.at < refused[0]!.at)).toBe(true);
    expect(scene.marks[0]?.values).toEqual(["43", "0"]);
    const newRefused = scene.ticks.filter((tick) => tick.lane === "new" && tick.tone === "fail");
    expect(newRefused).toHaveLength(3);
    expect(refusal("NOREPLICAS Not enough good replicas to write.")).toBe("NOREPLICAS");
    expect(refusal("client timeout")).toBe("client timeout");
  });

  it("with a majority quorum only the majority commits and nothing acknowledged is lost", () => {
    const scene = SCENES.quorum;
    expect(scene.ticks.filter((tick) => tick.lane === "old").every((t) => t.tone === "fail")).toBe(
      true,
    );
    const [a, b] = scene.marks;
    expect(a?.values).toEqual(["0", "0"]);
    expect(b?.values).toEqual(["30", "31"]);
    const oldLeader = scene.bands.find((band) => band.lane === "old" && band.kind === "leader")!;
    const newLeader = scene.bands.find(
      (band) => band.lane === "majority" && band.kind === "leader",
    )!;
    // In this run the old leader stepped down before the new one was elected.
    expect(oldLeader.to).toBeLessThan(newLeader.from);
  });

  it("a stopped lock holder overwrites the new holder unless the store checks the token", () => {
    for (const run of ["fencing/nofence", "fencing/fence"] as const) {
      const a = lockWrite(run, "A");
      const b = lockWrite(run, "B");
      expect(Number(b.token), run).toBeGreaterThan(Number(a.token));
      expect(b.at, run).toBeLessThan(a.at);
      expect(b.result, run).toBe("UPDATE 1");
    }
    expect(lockWrite("fencing/nofence", "A").result).toBe("UPDATE 1");
    expect(lockWrite("fencing/fence", "A").result).toBe("UPDATE 0");
    expect(SCENES.lease.marks[0]?.values).toEqual(["A", "0"]);
    expect(SCENES.fence.marks[0]?.values).toEqual(["B", "39"]);
    const staleOp = SCENES.fence.ops.find((op) => op.lane === "A")!;
    expect(staleOp.tone).toBe("block");
    expect(SCENES.lease.ops.find((op) => op.lane === "A")!.tone).toBe("fail");
    // A was stopped for longer than its lease.
    const stopped = SCENES.lease.bands.find((band) => band.kind === "stopped")!;
    const lease = SCENES.lease.bands.find((band) => band.lane === "A" && band.kind === "lease")!;
    expect(stopped.to).toBeGreaterThan(lease.to);
  });

  it("plays a run over the loop and holds its end", () => {
    const scene = SCENES.split;
    expect(runTimeAt(scene, 0)).toBe(scene.startMs);
    expect(runTimeAt(scene, 100_000)).toBe(scene.endMs);
    const [op] = SCENES.fence.ops;
    expect(phaseAt(op!, op!.from - 1)).toBe("pending");
    expect(phaseAt(op!, op!.from)).toBe("running");
    expect(phaseAt(op!, op!.to)).toBe("done");
  });

  it("stills the thumbnail on two masters", () => {
    const scene = SCENES[THUMBNAIL_SCENE];
    const still = runTimeAt(scene, THUMBNAIL_SCENARIO.stillAtMs, THUMBNAIL_SCENARIO.playMs);
    const masters = scene.bands.filter((band) => band.kind === "master");
    expect(masters).toHaveLength(2);
    for (const band of masters) expect(still).toBeGreaterThanOrEqual(band.from);
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(THUMBNAIL_SCENARIO.playMs + THUMBNAIL_SCENARIO.holdMs);
  });
});
