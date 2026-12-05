import { describe, expect, it } from "vitest";

import {
  answeredAt,
  etcdStopped,
  isRefusal,
  recorded,
  SCENE_TIMING,
  SCENES,
  shortAnswer,
  stepAt,
  THUMBNAIL_SCENARIO,
  THUMBNAIL_SCENE,
  type NodeScene,
} from "@/entities/pattern/catalog/quorum/simulation";
import { failuresTolerated, QuorumRegister } from "@/snippets/quorum/quorum";

const nodeScene = (id: keyof typeof SCENES) => SCENES[id] as NodeScene;
const last = (id: keyof typeof SCENES) => nodeScene(id).frames.at(-1)!.request!;

describe("quorum scenes", () => {
  it("ends each node scene on its recorded answer", () => {
    expect(last("overlap").answer).toBe("v2");
    expect(nodeScene("stale").frames[2]!.request!.answer).toBe("v1");
    expect(shortAnswer(last("stale").answer)).toBe("Unavailable");
    expect(last("hinted").answer).toBe("any");
    expect(nodeScene("serializable").frames[2]!.request!.answer).toBe("v1");
    expect(shortAnswer(last("serializable").answer)).toBe("timeout");
  });

  it("matches the recorded Cassandra levels with what the quorum model allows", () => {
    const grid = SCENES.levels;
    if (grid.kind !== "grid") throw new Error("levels is a grid");
    const needed = { ONE: 1, QUORUM: 2, ALL: 3 } as const;
    grid.rows.forEach((row, down) => {
      grid.columns.forEach((level, index) => {
        const reg = new QuorumRegister<string>(3);
        for (let replica = 3 - down; replica < 3; replica++) reg.setUp(replica, false);
        let modelOk = true;
        try {
          reg.write("x", needed[level as keyof typeof needed]);
        } catch {
          modelOk = false;
        }
        expect(row.cells[index]!.text === "OK", `${down} down ${level}`).toBe(modelOk);
      });
    });
  });

  it("reproduces the stale and overlapping reads with the quorum model", () => {
    const reg = new QuorumRegister<string>(3);
    reg.write("v1", 3);
    reg.setUp(2, false);
    reg.write("v2", 2);
    reg.setUp(2, true);
    reg.setUp(0, false);
    reg.setUp(1, false);
    expect(reg.read(1)).toBe(nodeScene("stale").frames[2]!.request!.answer);
    reg.setUp(0, true);
    expect(reg.read(2, [2])).toBe(last("overlap").answer);
  });

  it("records etcd tolerating as many failures as the majority allows", () => {
    for (const members of [3, 4, 5]) {
      const tolerated = failuresTolerated(members);
      for (let stopped = 1; stopped <= tolerated; stopped++)
        expect(etcdStopped(members, stopped)!.value, `${members}/${stopped}`).toBe("OK");
      expect(isRefusal(etcdStopped(members, tolerated + 1)!.value), `${members}`).toBe(true);
    }
    const split = SCENES.even;
    if (split.kind !== "grid") throw new Error("even is a grid");
    expect(split.rows[1]!.cells[2]!.text).toBe("timeout");
    expect(recorded("etcd-4", "config", 10).note).toBe("split {1 2} | {3 4}");
  });

  it("steps through the frames and answers in the second half of each", () => {
    expect(stepAt(4, 0)).toBe(0);
    expect(stepAt(4, SCENE_TIMING.playMs)).toBe(3);
    expect(answeredAt(4, 0)).toBe(false);
    expect(answeredAt(4, SCENE_TIMING.playMs / 4 - 1)).toBe(true);
    expect(answeredAt(4, SCENE_TIMING.playMs + 10)).toBe(true);
  });

  it("holds the thumbnail on the QUORUM read returning v2", () => {
    const scene = nodeScene(THUMBNAIL_SCENE);
    const frame = stepAt(
      scene.frames.length,
      THUMBNAIL_SCENARIO.stillAtMs,
      THUMBNAIL_SCENARIO.playMs,
    );
    expect(frame).toBe(scene.frames.length - 1);
    expect(scene.frames[frame]!.request!.answer).toBe("v2");
  });
});
