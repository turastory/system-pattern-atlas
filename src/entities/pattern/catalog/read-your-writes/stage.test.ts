import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/read-your-writes/recordedRuns";
import { runOf } from "@/entities/pattern/catalog/read-your-writes/simulation";
import {
  checkSpan,
  readsStarted,
  readTone,
  seconds,
  stripX,
} from "@/entities/pattern/catalog/read-your-writes/stage";

describe("read your writes stage helpers", () => {
  const strip = { x: 10, w: 200, spanMs: 2_000 };

  it("places recorded ms on the strip and clamps past its ends", () => {
    expect(stripX(strip, 0)).toBe(10);
    expect(stripX(strip, 1_000)).toBe(110);
    expect(stripX(strip, 5_000)).toBe(210);
    expect(stripX(strip, -5)).toBe(10);
  });

  it("colours stale reads red and fresh reads ink", () => {
    const [first, ...rest] = runOf(RECORDED, "replica").reads;
    expect(readTone(first!)).toBe("fail");
    expect(readTone(rest.at(-1)!)).toBe("on");
  });

  it("grows the check bar until the check ends", () => {
    const run = runOf(RECORDED, "lsn-wait");
    expect(checkSpan(run, 0)).toBeNull();
    expect(checkSpan(run, 500)).toEqual({ from: run.check!.from, to: 500 });
    expect(checkSpan(run, 2_100)?.to).toBe(run.check!.to);
    expect(readsStarted(run, 1_000)).toEqual([]);
    expect(readsStarted(run, 2_100)).toHaveLength(1);
  });

  it("labels ms in seconds", () => {
    expect(seconds(1_533)).toBe("1.5s");
  });
});
