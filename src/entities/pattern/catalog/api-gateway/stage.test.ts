import { describe, expect, it } from "vitest";

import { SCENES, simulate } from "@/entities/pattern/catalog/api-gateway/simulation";
import {
  legsOf,
  momentAt,
  packetsAt,
  stepMsOf,
} from "@/entities/pattern/catalog/api-gateway/stage";

const anchors = {
  clientOut: [1, 0],
  gatewayIn: [2, 0],
  gatewayOut: [3, 0],
  gatewayDown: [2.5, 1],
  homeIn: [2.5, 2],
  homeOut: [3, 2],
  orders: [4, -1],
  users: [4, 1],
} as const;

describe("api-gateway stage timing", () => {
  it("plays every scene in 3 to 9 s with the hold", () => {
    for (const scenario of Object.values(SCENES)) {
      const run = simulate(scenario);
      const length = run.hops.length * stepMsOf(run) + 1800;
      expect(length).toBeGreaterThanOrEqual(3000);
      expect(length).toBeLessThanOrEqual(9000);
    }
  });

  it("ends with every request done", () => {
    const run = simulate(SCENES.offload);
    expect(momentAt(run, run.hops.length * stepMsOf(run))).toEqual({
      done: run.hops.length,
      current: null,
    });
  });

  it("stops refused requests at the gateway and fans the aggregated call out", () => {
    const [, , refused] = simulate(SCENES.offload).hops;
    const [, , home] = simulate(SCENES.aggregate).hops;
    const [first] = simulate(SCENES.direct).hops;
    if (!refused || !home || !first) throw new Error("missing hops");
    expect(legsOf(refused, anchors, true)).toEqual({
      main: [[anchors.clientOut, anchors.gatewayIn]],
      fan: [],
    });
    const fanned = legsOf(home, anchors, true);
    expect(fanned.main).toHaveLength(2);
    expect(packetsAt(fanned, 0.9)).toHaveLength(2);
    const [early] = packetsAt(fanned, 0.1);
    expect(early?.leg).toEqual(fanned.main[0]);
    expect(early?.t).toBeCloseTo(0.3);
    expect(legsOf(first, anchors, false).main).toEqual([[anchors.clientOut, anchors.orders]]);
  });
});
