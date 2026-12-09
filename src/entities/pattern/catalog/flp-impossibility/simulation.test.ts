import { describe, expect, it } from "vitest";

import {
  adversaryFrames,
  frameAt,
  outcomeOf,
  senders,
  timelyFrames,
  type SceneId,
} from "@/entities/pattern/catalog/flp-impossibility/simulation";

describe("flp-impossibility scenes", () => {
  it("replays the recorded schedule through three rounds without a decision", () => {
    const { events, configs } = adversaryFrames();
    expect(events).toHaveLength(18);
    expect(configs.at(-1)?.procs.map((p) => p.round)).toEqual([4, 4, 4]);
    expect(configs.every((c) => c.procs.every((p) => p.decided === 3))).toBe(true);
  });

  it("decides 1 in the first round when everyone waits for everyone", () => {
    const { events, configs } = timelyFrames();
    expect(events).toHaveLength(6);
    expect(configs.at(-1)?.procs.map((p) => p.decided)).toEqual([1, 1, 1]);
  });

  it("maps steps and shares", () => {
    expect(senders(6)).toEqual([1, 2]);
    expect(frameAt(0, 18)).toBe(0);
    expect(frameAt(1, 18)).toBe(18);
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["timely", "valence", "adversary", "explore", "coin", "gst"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
