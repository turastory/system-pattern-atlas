import { describe, expect, it } from "vitest";

import {
  doneAt,
  LEG_MS,
  legAt,
  runEnd,
  tallyAt,
} from "@/entities/pattern/catalog/l4-l7-load-balancer/stage";
import { BASE_PARAMS, simulate } from "@/entities/pattern/catalog/l4-l7-load-balancer/simulation";

describe("l4-l7 stage helpers", () => {
  const request = { id: 0, client: 0, at: 100, tried: ["c", "a"], status: 200 } as const;

  it("moves a request to the balancer, then one leg per backend tried", () => {
    expect(legAt(request, 50)).toBeNull();
    expect(legAt(request, 100 + LEG_MS / 2)).toEqual({ kind: "toLb", t: 0.5 });
    expect(legAt(request, 100 + LEG_MS)).toMatchObject({ kind: "toBackend", backend: "c" });
    expect(legAt(request, 100 + 2 * LEG_MS)).toMatchObject({
      kind: "toBackend",
      backend: "a",
      ok: true,
    });
    expect(legAt(request, doneAt(request))).toBeNull();
  });

  it("marks the last leg of a failed request as failed", () => {
    const failed = { ...request, tried: ["c"], status: 503 } as const;
    expect(legAt(failed, 100 + LEG_MS)).toMatchObject({ backend: "c", ok: false });
  });

  it("counts only finished trips", () => {
    const run = simulate(BASE_PARAMS);
    expect(tallyAt(run, 0).done).toBe(0);
    expect(tallyAt(run, runEnd(run)).counts).toEqual({ a: 24, b: 12, c: 12 });
    const failing = simulate({ ...BASE_PARAMS, failing: "c" });
    expect(tallyAt(failing, runEnd(failing)).failedBy).toEqual({ a: 0, b: 0, c: 12 });
  });
});
