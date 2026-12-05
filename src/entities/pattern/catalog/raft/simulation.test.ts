import { describe, expect, it } from "vitest";

import {
  conflictLine,
  electionTimes,
  playMs,
  rejectedVote,
  runRows,
  SCENE_TIMING,
  SCENES,
  THUMBNAIL_SCENARIO,
  TIMINGS,
  type NodeScene,
  type SceneId,
} from "@/entities/pattern/catalog/raft/simulation";

const nodes = (id: SceneId) => SCENES[id] as NodeScene;
const last = (id: SceneId) => nodes(id).frames.at(-1)!;
const at = (id: SceneId, frame: number, member: string) =>
  nodes(id).frames[frame]!.members.find((m) => m.id === member)!;

describe("raft scenes", () => {
  it("replays the recorded put on a steady cluster", () => {
    expect(nodes("replicate").frames[0]!.members.map((m) => m.index)).toEqual([8, 8, 8]);
    expect(last("replicate").members.map((m) => m.index)).toEqual([9, 9, 9]);
    expect(last("replicate").caption.args).toMatchObject({ ms: "3.8" });
  });

  it("elects e3 at term 3 after e2 is killed", () => {
    const end = last("election");
    expect(end.members.map((m) => [m.id, m.role, m.term])).toEqual([
      ["e1", "follower", 3],
      ["e2", "none", 2],
      ["e3", "leader", 3],
    ]);
    expect(end.caption.args).toMatchObject({ ms: 1009 });
  });

  it("keeps every recorded election within [timeout, 2 x timeout)", () => {
    for (const { election } of TIMINGS) {
      const times = electionTimes(election);
      expect(times, String(election)).toHaveLength(5);
      for (const ms of times) {
        expect(ms).toBeGreaterThanOrEqual(election);
        expect(ms).toBeLessThan(2 * election);
      }
    }
    const elections = TIMINGS.flatMap(({ election }) =>
      runRows(`timing-${election}`).filter((row) => row.metric === "elections"),
    );
    expect(elections.map((row) => row.value)).toEqual(Array.from({ length: 15 }, () => "1"));
  });

  it("commits with a follower cut off and catches it up", () => {
    expect(nodes("commit").frames[2]!.members.map((m) => m.index)).toEqual([10, 10, 9]);
    expect(last("commit").members.map((m) => m.index)).toEqual([10, 10, 10]);
    expect(last("commit").caption.args).toMatchObject({ ms: "25" });
  });

  it("replaces the old leader's uncommitted entry", () => {
    expect(conflictLine()).toEqual({ node: "e2", index: 11, existing: 2, conflicting: 3 });
    const cut = at("conflict", 2, "e2");
    expect(cut.log!.map((cell) => [cell.index, cell.term, cell.committed])).toEqual([
      [10, 2, true],
      [11, 2, false],
    ]);
    const healed = at("conflict", 4, "e2");
    expect(healed.log!.map((cell) => cell.term)).toEqual([2, 3, 3, 3]);
    expect(last("conflict").caption.args).toMatchObject({ value: "majority" });
  });

  it("refuses the stale member's pre-vote and elects the up-to-date one", () => {
    expect(rejectedVote()).toEqual({
      voter: "e1",
      voterTerm: 2,
      voterIndex: 208,
      candidate: "e3",
      candidateTerm: 2,
      candidateIndex: 8,
      trial: 1,
    });
    expect(last("restriction").members.find((m) => m.role === "leader")).toMatchObject({
      id: "e1",
      term: 3,
    });
  });

  it("counts the learner only after the promotion", () => {
    const frames = nodes("learner").frames;
    expect(frames[0]!.caption.args).toMatchObject({ result: "refused" });
    expect(at("learner", 1, "e4")).toMatchObject({ role: "learner", index: 1015 });
    expect(frames[2]!.caption.args).toMatchObject({ result: "client timeout" });
    expect(last("learner").members.map((m) => [m.role === "learner", m.index])).toEqual([
      [false, 1019],
      [false, 1019],
      [false, 1019],
      [false, 1019],
    ]);
  });

  it("loops every scene in 3 to 9 seconds", () => {
    for (const [id, scene] of Object.entries(SCENES)) {
      const period =
        scene.kind === "nodes"
          ? playMs(scene.frames.length) + SCENE_TIMING.holdMs
          : scene.rows.reduce((sum, row) => sum + row.ms.length, 0) * 380 + SCENE_TIMING.holdMs;
      expect(period, id).toBeGreaterThanOrEqual(3_000);
      expect(period, id).toBeLessThanOrEqual(9_000);
    }
    expect(THUMBNAIL_SCENARIO.periodMs).toBeGreaterThanOrEqual(3_000);
    expect(THUMBNAIL_SCENARIO.periodMs).toBeLessThanOrEqual(9_000);
  });
});
