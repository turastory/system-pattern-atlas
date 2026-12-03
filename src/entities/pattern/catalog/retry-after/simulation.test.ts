import { describe, expect, it } from "vitest";

import {
  CLIENT,
  HERD,
  lastSuccess,
  rejections,
  run,
  SINGLE,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/retry-after/simulation";
import { attemptBins, clientRow, clientTally } from "@/entities/pattern/catalog/retry-after/stage";

describe("retry-after simulation", () => {
  it("thumbnail: back-off collects four 429s and gets through at 3.75 s", () => {
    const [none, same] = THUMBNAIL_SCENARIO.runs.map((params) => run(params));
    const client = none!.clients[0]!;
    expect(client.attempts.map((a) => [a.at, a.status])).toEqual([
      [0, 429],
      [250, 429],
      [750, 429],
      [1750, 429],
      [3750, 200],
    ]);
    expect(client.attempts.every((a) => a.retryAfter === undefined)).toBe(true);
    // Retry-After: 3 at 0 s, one wait, through at 3 s.
    expect(same!.clients[0]!.attempts.map((a) => [a.at, a.status, a.retryAfter])).toEqual([
      [0, 429, 3],
      [3000, 200, undefined],
    ]);
  });

  it("sends everyone back together with the same value", () => {
    const result = run({ ...HERD, hint: "same" });
    expect(rejections(result)).toBe(50);
    expect(lastSuccess(result)).toBe(6190);
    const at3 = result.attempts.filter((a) => a.at >= 3000 && a.at < 3250);
    expect(at3.length).toBe(20);
    expect(at3.filter((a) => a.status === 200).length).toBe(5);
  });

  it("spreads comebacks with client jitter, but not to the server's pace", () => {
    const result = run({ ...HERD, hint: "same", client: { ...CLIENT, retryAfterJitter: 0.5 } });
    expect(rejections(result)).toBe(36);
    expect(lastSuccess(result)).toBe(6408);
  });

  it("books comebacks at the server's pace: only the first 20 are rejected", () => {
    const result = run({ ...HERD, hint: "spread" });
    expect(rejections(result)).toBe(20);
    expect(lastSuccess(result)).toBe(6190);
    for (const second of [3, 4, 5, 6]) {
      const inSecond = result.attempts.filter((a) => Math.floor(a.at / 1000) === second);
      expect(inSecond.map((a) => a.status)).toEqual([200, 200, 200, 200, 200]);
    }
  });

  it("gives up after maxAttempts", () => {
    const result = run({ ...SINGLE, hint: "none", openAtMs: 60_000 });
    expect(result.clients[0]!.attempts.length).toBe(SINGLE.maxAttempts);
    expect(lastSuccess(result)).toBeUndefined();
  });

  it("draws waits and attempts up to the clock", () => {
    const client = run(THUMBNAIL_SCENARIO.runs[1]).clients[0]!;
    const row = clientRow(client, 1500);
    expect(row.marks).toEqual([{ at: 0, shape: "dot", tone: "block" }]);
    expect(row.spans).toEqual([{ from: 0, to: 1500, style: "dashed", tone: "on" }]);
    expect(row.waitLabels).toEqual([{ from: 0, to: 3000, text: "Retry-After: 3" }]);
    expect(clientTally(client, 4000)).toEqual({ rejected: 1, okAt: 3000 });
    const bins = attemptBins(run({ ...HERD, hint: "same" }), 3249, 250);
    expect(bins[0]?.segments).toEqual([
      { value: 0, tone: "on" },
      { value: 20, tone: "block" },
    ]);
    expect(bins[12]?.segments).toEqual([
      { value: 5, tone: "on" },
      { value: 15, tone: "block" },
    ]);
  });
});
