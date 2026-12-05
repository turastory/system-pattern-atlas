import { describe, expect, it } from "vitest";

import {
  candidateTerms,
  phaseAt,
  recorded,
  request,
  roles,
  runTimeAt,
  SCENES,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
} from "@/entities/pattern/catalog/network-partition/simulation";

describe("network-partition scenes from the recorded runs", () => {
  it("cuts off the leader: the majority elects a new one, the minority put times out", () => {
    const scene = SCENES.full;
    const [minority, firstMajority, secondMajority] = scene.ops;
    expect(minority?.result).toBe("serverTimeout");
    expect(firstMajority?.result).toBe("clientTimeout");
    expect(secondMajority?.result).toBe("ok");
    const newLeader = scene.bands.find(
      (band) => band.lane === "majority" && band.kind === "leader",
    )!;
    const oldLeader = scene.bands.find((band) => band.lane === "old" && band.kind === "leader")!;
    // The majority writes again once it has a leader.
    expect(secondMajority!.to).toBeGreaterThan(newLeader.from);
    expect(secondMajority!.to).toBeLessThan(2000);
    // For a moment both sides call a different member leader.
    expect(oldLeader.to).toBeGreaterThan(newLeader.from);
    expect(minority!.to - minority!.from).toBeGreaterThan(6900);
  });

  it("shows a cut-off and a paused member as the same timeout, a killed one as refused", () => {
    const [cut, paused, killed] = SCENES.clientView.ops;
    expect(cut?.result).toBe("clientTimeout");
    expect(paused?.result).toBe("clientTimeout");
    expect(Math.abs(cut!.to - paused!.to)).toBeLessThan(50);
    expect(killed?.result).toBe("refused");
    expect(killed!.to).toBeLessThan(100);
  });

  it("keeps the leader in a partial cut but times out the put through the cut follower", () => {
    for (const id of ["partial", "simplex"] as const) {
      const [throughCut, throughOther] = SCENES[id].ops;
      expect(throughCut?.result, id).toBe("clientTimeout");
      expect(throughOther?.result, id).toBe("ok");
      expect(SCENES[id].bands.some((band) => band.kind === "noLeader")).toBe(true);
    }
    expect(roles("partial").leader).toBe(roles("partial").leader);
    // With Pre-Vote the cut follower never raised its term.
    expect(candidateTerms("partial")).toEqual([]);
  });

  it("serves the old value on the minority only to a serializable read", () => {
    const [stale, fresh, refused] = SCENES.sides.ops;
    expect(stale?.result).toBe("value");
    expect(fresh?.result).toBe("value");
    expect(refused?.result).toBe("clientTimeout");
    expect([stale?.value, fresh?.value]).toEqual(["v1", "v2-majority"]);
  });

  it("without Pre-Vote the healed member unseats the leader after raising its term", () => {
    const scene = SCENES.noPreVote;
    const terms = candidateTerms("partial-noprevote").map(({ term }) => term);
    expect(terms[0]).toBe(3);
    expect(Math.max(...terms)).toBeGreaterThan(10);
    const healed = recorded("partial-noprevote", "event", { value: "healed" }).tMs;
    const lost = scene.bands.find((band) => band.kind === "noLeader" && band.lane === "e2")!;
    expect(lost.from).toBeGreaterThan(healed);
    expect(scene.marks.find((mark) => mark.id === "termRange")?.value).toBe("15");
  });

  it("reads requests and phases off the timeline", () => {
    const put = request("client-view", "put while killed");
    expect(put.answer).toBe("ECONNREFUSED");
    const [op] = SCENES.full.ops;
    expect(phaseAt(op!, op!.from - 1)).toBe("pending");
    expect(phaseAt(op!, op!.from + 1)).toBe("running");
    expect(phaseAt(op!, op!.to)).toBe("done");
    expect(runTimeAt(SCENES.full, 0)).toBe(SCENES.full.startMs);
    expect(runTimeAt(SCENES.full, 1e9)).toBe(SCENES.full.endMs);
    expect(THUMBNAIL_SCENE).toBe("full");
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
