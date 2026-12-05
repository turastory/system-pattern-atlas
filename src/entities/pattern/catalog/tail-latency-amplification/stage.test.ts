import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  simulate,
} from "@/entities/pattern/catalog/tail-latency-amplification/simulation";
import {
  leafPosition,
  leafState,
} from "@/entities/pattern/catalog/tail-latency-amplification/stage";

describe("tail latency stage", () => {
  it("shows a slow call as late until it answers", () => {
    const run = simulate(BASE_PARAMS);
    const request = run.requests.find((item) => item.calls.some((call) => call.isSlow));
    const slow = request?.calls.find((call) => call.isSlow);
    if (!request || !slow) throw new Error("no slow call");
    expect(leafState(slow, request, 100, null)).toBe("late");
    expect(leafState(slow, request, slow.latencyMs, null)).toBe("answered");
  });

  it("turns a hedged leaf blue from the hedge time on", () => {
    const run = simulate({ ...BASE_PARAMS, hedgeAfterMs: 100 });
    const request = run.requests.find((item) => item.calls.some((call) => call.source === "hedge"));
    const call = request?.calls.find((item) => item.source === "hedge");
    if (!request || !call) throw new Error("no hedge");
    expect(leafState(call, request, 90, 100)).toBe("late");
    expect(leafState(call, request, 100, 100)).toBe("hedging");
  });

  it("lays 100 leaves out in a centred 10 by 10 grid", () => {
    expect(leafPosition(0, 100, 10, 10)).toEqual({ x: -45, y: -45 });
    expect(leafPosition(99, 100, 10, 10)).toEqual({ x: 45, y: 45 });
    expect(leafPosition(0, 1, 10, 10)).toEqual({ x: 0, y: 0 });
  });
});
