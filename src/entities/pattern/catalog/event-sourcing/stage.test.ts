import { describe, expect, it } from "vitest";

import { SCENES, simulate } from "@/entities/pattern/catalog/event-sourcing/simulation";
import { frameAt, HOLD_MS, playMsOf } from "@/entities/pattern/catalog/event-sourcing/stage";

describe("event-sourcing stage timing", () => {
  it("plays every scene in 3 to 9 s with the hold", () => {
    for (const id of SCENES) {
      const length = playMsOf(simulate(id).frames.length) + HOLD_MS;
      expect(length, id).toBeGreaterThanOrEqual(3000);
      expect(length, id).toBeLessThanOrEqual(9000);
    }
  });

  it("steps through the frames in order and holds the last", () => {
    const frames = simulate("replay").frames.length;
    expect(frameAt(frames, 0)).toEqual({ index: 0, t: 0 });
    expect(frameAt(frames, playMsOf(frames) - 1).index).toBe(frames - 1);
    expect(frameAt(frames, playMsOf(frames) + 500)).toEqual({ index: frames - 1, t: 1 });
  });
});
