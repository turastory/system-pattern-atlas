import { describe, expect, it } from "vitest";

import {
  HEAD,
  KEEP_ALL,
  TAIL,
  type TraceItem,
} from "@/entities/pattern/catalog/trace-sampling/simulation";
import {
  dotAt,
  kindTone,
  logShare,
  settledAtMs,
  type Lane,
} from "@/entities/pattern/catalog/trace-sampling/stage";
import { isRatioSampled } from "@/snippets/trace-sampling/sampling";

const LANE: Lane = { from: 0, gate: 50, bufferFrom: 40, bufferTo: 140, to: 200, speed: 0.1 };
const item = (traceId: string, kind: TraceItem["kind"] = "ok"): TraceItem => ({
  id: 0,
  traceId,
  kind,
  spans: 7,
  startMs: 100,
  durationMs: kind === "slow" ? 312 : 12,
});
const dropped = "4bf92f3577b34da6ffffffffffffffff";
const kept = "4bf92f3577b34da60000000000000001";

describe("trace-sampling stage", () => {
  it("uses trace IDs the head sampler drops and keeps", () => {
    expect(isRatioSampled(dropped, 0.1)).toBe(false);
    expect(isRatioSampled(kept, 0.1)).toBe(true);
  });

  it("moves a dot from its start and stores a kept trace at the end", () => {
    expect(dotAt(item(kept), KEEP_ALL, LANE, 50)).toBeNull();
    expect(dotAt(item(kept), KEEP_ALL, LANE, 600)).toEqual({ x: 50, opacity: 1, isStored: false });
    expect(dotAt(item(kept), KEEP_ALL, LANE, 9999)!.isStored).toBe(true);
  });

  it("fades a head drop at the gate", () => {
    expect(dotAt(item(dropped), HEAD, LANE, 750)!.x).toBe(50);
    expect(dotAt(item(dropped), HEAD, LANE, 750)!.opacity).toBe(0.5);
    expect(dotAt(item(dropped), HEAD, LANE, 2000)!.opacity).toBe(0);
  });

  it("holds a tail trace across the buffer for exactly decision_wait", () => {
    const entered = 100 + 400;
    expect(dotAt(item(dropped, "error"), TAIL, LANE, entered)!.x).toBe(40);
    const leaves = dotAt(item(dropped, "error"), TAIL, LANE, entered + 1200)!;
    expect(leaves.x).toBe(140);
    expect(dotAt(item(dropped, "error"), TAIL, LANE, 9999)!.isStored).toBe(true);
    expect(dotAt(item(dropped), TAIL, LANE, entered + 1200 + 300)!.opacity).toBe(0);
  });

  it("settles when the last dot is stored", () => {
    const items = [item(kept)];
    expect(settledAtMs(items, KEEP_ALL, LANE)).toBe(2100);
    expect(settledAtMs(items, TAIL, LANE)).toBe(100 + 1000 + 1200);
  });

  it("colours errors red and slow traces amber, on a log axis for rates", () => {
    expect(kindTone("error")).toBe("fail");
    expect(kindTone("slow")).toBe("block");
    expect(kindTone("ok")).toBe("on");
    expect(logShare(1, 0.01, 100)).toBeCloseTo(0.5);
  });
});
