import { describe, expect, it } from "vitest";

import {
  closedLoop,
  correctForOmission,
  fromIntended,
  fromSend,
  openLoop,
  percentile,
  respond,
  type LoadModel,
} from "@/snippets/coordinated-omission/omission";

// The recorded run's shape: 500 requests/s for 40 s, 1 ms answers, 1 s pauses at 10 s and 30 s.
const MODEL: LoadModel = {
  rate: 500,
  durationMs: 40_000,
  serviceMs: 1,
  stalls: [
    { fromMs: 10_000, toMs: 11_000 },
    { fromMs: 30_000, toMs: 31_000 },
  ],
};
const slow = (values: number[]) => values.filter((value) => value > 50).length;

describe("coordinated omission", () => {
  it("answers after the pause a request runs into", () => {
    expect(respond(5, 1, MODEL.stalls)).toBe(6);
    expect(respond(10_400, 1, MODEL.stalls)).toBe(11_001);
  });

  it("leaves one slow sample per loop per pause in a closed loop", () => {
    const samples = closedLoop(MODEL, 4);
    expect(slow(samples.map(fromSend))).toBe(8);
    expect(samples.length).toBeLessThan(19_100);
    expect(percentile(samples.map(fromSend), 0.99)).toBe(1);
    expect(percentile(samples.map(fromSend), 0.999)).toBe(1);
  });

  it("sends every scheduled request in an open loop and sees the pauses", () => {
    const samples = openLoop(MODEL);
    expect(samples).toHaveLength(20_000);
    // Due every 2 ms; those due in the first 950 ms of each pause wait more than 50 ms.
    expect(slow(samples.map(fromIntended))).toBe(2 * 476);
    expect(percentile(samples.map(fromIntended), 0.99)).toBeGreaterThan(750);
    expect(percentile(samples.map(fromIntended), 0.5)).toBe(1);
  });

  it("hides the pauses again when a pooled sender measures from the actual send", () => {
    const samples = openLoop(MODEL, 4);
    expect(percentile(samples.map(fromSend), 0.99)).toBe(1);
    expect(percentile(samples.map(fromIntended), 0.99)).toBeGreaterThan(750);
  });

  it("fills in the missing samples with the expected interval", () => {
    expect(correctForOmission([1, 30], 8)).toEqual([1, 30, 22, 14]);
    const raw = closedLoop(MODEL, 4).map(fromSend);
    const corrected = correctForOmission(raw, 8);
    const open = openLoop(MODEL).map(fromIntended);
    expect(Math.abs(percentile(corrected, 0.99) - percentile(open, 0.99))).toBeLessThan(30);
  });
});
