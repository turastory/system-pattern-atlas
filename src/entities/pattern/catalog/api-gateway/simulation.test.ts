import { describe, expect, it } from "vitest";

import {
  outcomeOf,
  receivedBy,
  refusedAtServices,
  SCENES,
  screenMs,
  simulate,
  stoppedAtGateway,
  type SceneId,
} from "@/entities/pattern/catalog/api-gateway/simulation";

describe("api-gateway model", () => {
  it("pins the golden numbers of every scene", () => {
    const got = Object.fromEntries(
      (Object.keys(SCENES) as SceneId[]).map((id) => {
        const run = simulate(SCENES[id]);
        return [
          id,
          {
            statuses: run.hops.map((hop) => hop.status),
            received: receivedBy(run, run.hops.length),
            refusedAtServices: refusedAtServices(run),
            gateway401: stoppedAtGateway(run, 401),
            gateway429: stoppedAtGateway(run, 429),
            screenMs: screenMs(run),
          },
        ];
      }),
    );
    expect(got).toEqual({
      direct: {
        statuses: [200, 200, 401, 200, 401, 200],
        received: { orders: 3, users: 3, home: 0 },
        refusedAtServices: 2,
        gateway401: 0,
        gateway429: 0,
        screenMs: [300],
      },
      routing: {
        statuses: [200, 200, 401, 200, 401, 200],
        received: { orders: 3, users: 3, home: 0 },
        refusedAtServices: 2,
        gateway401: 0,
        gateway429: 0,
        screenMs: [312],
      },
      offload: {
        statuses: [200, 200, 401, 200, 401, 200],
        received: { orders: 1, users: 3, home: 0 },
        refusedAtServices: 0,
        gateway401: 2,
        gateway429: 0,
        screenMs: [308],
      },
      limit: {
        statuses: [200, 200, 200, 200, 429, 429, 429, 429, 200, 200],
        received: { orders: 5, users: 1, home: 0 },
        refusedAtServices: 0,
        gateway401: 0,
        gateway429: 4,
        screenMs: [512],
      },
      aggregate: {
        statuses: [200, 200, 200],
        received: { orders: 2, users: 2, home: 1 },
        refusedAtServices: 0,
        gateway401: 0,
        gateway429: 0,
        screenMs: [104, 54],
      },
      down: {
        statuses: [0, 0, 0],
        received: { orders: 0, users: 0, home: 0 },
        refusedAtServices: 0,
        gateway401: 0,
        gateway429: 0,
        screenMs: [100, 50],
      },
    });
  });

  it("ends every scene as its chapter says", () => {
    for (const id of Object.keys(SCENES) as SceneId[])
      expect(outcomeOf(id), id).not.toBe("unexpected");
  });
});
