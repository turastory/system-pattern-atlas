import { describe, expect, it } from "vitest";

import { BASE_PARAMS, simulate } from "@/entities/pattern/catalog/percentiles/simulation";
import {
  arrivalX,
  dotTone,
  latencyY,
  ninesX,
  spreadLabels,
} from "@/entities/pattern/catalog/percentiles/stage";

const PLOT = { x: 10, w: 100, base: 100, h: 50, maxMs: 200 };

describe("percentiles stage", () => {
  it("maps latency to height and clips at the top", () => {
    expect(latencyY(PLOT, 0)).toBe(100);
    expect(latencyY(PLOT, 100)).toBe(75);
    expect(latencyY(PLOT, 999)).toBe(50);
  });

  it("maps arrival time across the plot", () => {
    const run = simulate(BASE_PARAMS, 1);
    expect(arrivalX(PLOT, run, 0)).toBe(10);
    expect(arrivalX(PLOT, run, 3000)).toBe(60);
  });

  it("spaces 90%, 99% and 99.9% evenly", () => {
    expect(ninesX(0)).toBe(0);
    expect(ninesX(0.9)).toBeCloseTo(1 / 3);
    expect(ninesX(0.99)).toBeCloseTo(2 / 3);
    expect(ninesX(0.999)).toBeCloseTo(1);
  });

  it("colours paused requests amber and keeps labels apart", () => {
    const run = simulate(BASE_PARAMS, 1);
    expect(dotTone(run.requests.find((request) => request.isStalled)!)).toBe("block");
    expect(dotTone(run.requests[0]!)).toBe("on");
    expect(spreadLabels(100, 98, 12)).toBe(88);
    expect(spreadLabels(100, 40, 12)).toBe(40);
  });
});
