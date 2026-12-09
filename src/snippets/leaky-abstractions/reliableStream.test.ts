import { describe, expect, it } from "vitest";

import { createRng } from "@/shared/sim/rng";
import {
  type LinkConfig,
  percentile,
  report,
  sendStream,
} from "@/snippets/leaky-abstractions/reliableStream";

const link = (lossRate: number): LinkConfig => ({
  lossRate,
  oneWayMs: 20,
  rtoMs: 200,
  maxRtoMs: 60_000,
  maxRetransmits: 6,
});

describe("a reliable stream over a lossy link", () => {
  it("delivers every message once and in order while the link loses some packets", () => {
    for (const loss of [0, 0.01, 0.05, 0.1]) {
      const r = report(sendStream(link(loss), 1000, createRng(1)));
      expect(r.broken, `loss ${loss}`).toBe(false);
      expect(r.acknowledged).toBe(1000);
      expect(r.inOrder).toBe(true);
    }
  });

  it("lets the loss show up as time", () => {
    const clean = report(sendStream(link(0), 1000, createRng(1)));
    const lossy = report(sendStream(link(0.1), 1000, createRng(1)));
    expect(clean.p99Ms).toBe(40);
    expect(lossy.p50Ms).toBe(40);
    expect(lossy.p99Ms).toBeGreaterThan(5 * clean.p99Ms);
    expect(lossy.retransmissions).toBeGreaterThan(0);
  });

  it("drops the copy sent again after a lost acknowledgement", () => {
    // Data arrives, the acknowledgement is lost, the second copy and its acknowledgement arrive.
    const draws = [0.9, 0.1, 0.9, 0.9];
    const result = sendStream({ ...link(0.5) }, 1, () => draws.shift()!);
    expect(result.received).toEqual([0]);
    expect(result.duplicatesDropped).toBe(1);
    expect(result.messages[0]!.latencyMs).toBe(200 + 40);
  });

  it("breaks the stream when nothing gets through", () => {
    const result = sendStream(link(1), 5, createRng(1));
    expect(result.brokenAtSeq).toBe(0);
    expect(result.received).toEqual([]);
    expect(result.messages[0]!.transmissions.map((t) => t.startMs)).toEqual([
      0, 200, 600, 1400, 3000, 6200, 12600,
    ]);
  });

  it("takes the nearest-rank percentile", () => {
    expect(percentile([3, 1, 2], 0.5)).toBe(2);
    expect(percentile([], 0.5)).toBe(0);
  });
});
