import { describe, expect, it } from "vitest";

import {
  LOSS_RATES,
  SCENE_STREAM,
  sceneStream,
  streamReport,
  streamRun,
} from "@/entities/pattern/catalog/leaky-abstractions/simulation";

describe("leaky-abstractions stream runs (seed 1, 1,000 messages)", () => {
  it("pins the numbers the story quotes", () => {
    const at = (loss: number) => streamReport(loss);
    expect(at(0)).toMatchObject({ acknowledged: 1000, p99Ms: 40, retransmissions: 0 });
    expect(at(0.01)).toMatchObject({ acknowledged: 1000, p99Ms: 240, retransmissions: 17 });
    expect(at(0.1)).toMatchObject({
      acknowledged: 1000,
      inOrder: true,
      retransmissions: 256,
      duplicatesDropped: 120,
      p50Ms: 40,
      p99Ms: 640,
      maxMs: 3040,
      broken: false,
    });
    expect(at(0.2)).toMatchObject({ acknowledged: 429, broken: true, inOrder: true });
    expect(streamRun(0.2).brokenAtSeq).toBe(429);
    expect(streamRun(1).brokenAtSeq).toBe(0);
    expect(streamRun(1).messages[0]!.transmissions).toHaveLength(7);
  });

  it("covers every loss rate the scene draws", () => {
    expect(LOSS_RATES).toEqual([0, 0.01, 0.1, 0.2, 1]);
  });

  it("loses data and acknowledgements in the first scene and still delivers in order", () => {
    const result = sceneStream();
    expect(result.received).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const fates = result.messages.map((m) =>
      m.transmissions.map((t) => (t.dataArrived ? (t.ackArrived ? "A" : "a") : "x")).join(""),
    );
    expect(fates).toEqual(["aA", "axA", "A", "axA", "A", "A", "A", "A"]);
    for (const m of result.messages) expect(m.latencyMs!).toBeLessThan(SCENE_STREAM.axisMs);
  });
});
