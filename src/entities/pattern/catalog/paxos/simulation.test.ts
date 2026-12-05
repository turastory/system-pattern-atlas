import { describe, expect, it } from "vitest";

import {
  answeredAt,
  framesOf,
  playMs,
  SCENE_TIMING,
  runRows,
  SCENES,
  stepAt,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  type NodeScene,
  type SceneId,
} from "@/entities/pattern/catalog/paxos/simulation";
import { MemoryTransport, Proposer } from "@/snippets/paxos/paxos";

const nodes = (id: SceneId) => SCENES[id] as NodeScene;
const last = (id: SceneId) => nodes(id).frames.at(-1)!;

describe("paxos scenes", () => {
  it("ends each case on the chosen value the learner recorded", () => {
    expect(last("basic").chosen).toEqual(["1.1=A"]);
    expect(last("repropose").chosen).toEqual(["1.2=A"]);
    expect(last("broken").chosen).toEqual(["1.2=B"]);
    expect(last("duel").chosen).toEqual(["9.1=A"]);
    expect(nodes("broken").frames.find((frame) => frame.step === 3)!.chosen).toEqual(["1.1=A"]);
  });

  it("replays the acceptors' state from their recorded answers", () => {
    const repropose = framesOf(runRows("repropose"));
    const after = (step: number) => repropose.find((frame) => frame.step === step)!.acceptors;
    expect(after(2).map((a) => a.accepted)).toEqual(["1.1=A", "1.1=A", undefined]);
    expect(after(5).map((a) => a.accepted)).toEqual(["1.1=A", "1.2=A", "1.2=A"]);
    expect(repropose.find((frame) => frame.step === 4)!.decision).toEqual({
      proposer: "P2",
      value: "A",
      own: "B",
    });
    const oneDown = framesOf(runRows("oneDown"));
    expect(oneDown.find((frame) => frame.blocked)!.acceptors.map((a) => a.up)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it("keeps a restarted acceptor's promise", () => {
    const frames = nodes("restart").frames;
    expect(frames[2]!.acceptors[0]).toMatchObject({ promised: "1.2", restarted: true });
    expect(last("restart").request!.answers).toEqual([{ to: "a1", answer: "refused" }]);
  });

  it("reproduces every recorded case with the snippet's model", () => {
    // repropose and broken: A accepted by a1, a2; P2 hears from a2, a3.
    for (const follow of [true, false]) {
      const t = new MemoryTransport(3);
      const p1 = new Proposer(1, 3);
      const n1 = p1.nextBallot();
      p1.prepare(t, n1, 1);
      t.acceptors[0]!.accept(n1, 1, "A");
      t.acceptors[1]!.accept(n1, 1, "A");
      t.down.add(0);
      const p2 = new Proposer(2, 3);
      const n2 = { round: 1, proposer: 2 };
      const promises = p2.prepare(t, n2, 1)!;
      const value = follow
        ? (promises.flatMap((p) => [...p.accepted.values()])[0]?.value ?? "B")
        : "B";
      expect(p2.accept(t, n2, 1, value)).toBe(true);
      expect(t.acceptors[2]!.log.get(1)!.value).toBe(
        follow
          ? last("repropose").chosen![0]!.split("=")[1]
          : last("broken").chosen![0]!.split("=")[1],
      );
    }
    // duel: four rounds choose nothing, then P1 alone chooses at its last ballot.
    const duel = runRows("duel").filter((row) => row.metric.startsWith("accept"));
    const refused = duel.filter((row) => row.value.startsWith("refused"));
    expect(refused).toHaveLength(24);
    expect(duel.filter((row) => row.value === "accepted").map((row) => row.metric)).toEqual([
      "accept 9.1 A",
      "accept 9.1 A",
      "accept 9.1 A",
    ]);
  });

  it("counts requests like the snippet's model", () => {
    const multi = SCENES.multi;
    if (multi.kind !== "count") throw new Error("multi counts requests");
    expect([multi.basic, multi.leader]).toEqual([30, 18]);
    expect(multi.leader / multi.acceptors).toBe(1 + multi.values);
  });

  it("steps through the frames and answers in the second half of each", () => {
    expect(stepAt(4, 0)).toBe(0);
    expect(stepAt(4, 10_000)).toBe(3);
    expect(answeredAt(4, 100)).toBe(false);
    expect(answeredAt(4, 600)).toBe(true);
  });

  it("holds the thumbnail on A chosen again", () => {
    const scene = nodes(THUMBNAIL_SCENE);
    const frame = stepAt(
      scene.frames.length,
      THUMBNAIL_SCENARIO.stillAtMs,
      THUMBNAIL_SCENARIO.frameMs,
    );
    expect(frame).toBe(scene.frames.length - 1);
    expect(scene.frames[frame]!.chosen).toEqual(["1.2=A"]);
    expect(THUMBNAIL_SCENARIO.periodMs).toBeGreaterThanOrEqual(3_000);
    expect(THUMBNAIL_SCENARIO.periodMs).toBeLessThanOrEqual(9_000);
  });

  it("loops every scene between 3 and 9 seconds", () => {
    for (const scene of Object.values(SCENES)) {
      if (scene.kind !== "nodes") continue;
      const period = playMs(scene.frames.length) + SCENE_TIMING.holdMs;
      expect(period, scene.id).toBeGreaterThanOrEqual(3_000);
      expect(period, scene.id).toBeLessThanOrEqual(9_000);
    }
  });
});
