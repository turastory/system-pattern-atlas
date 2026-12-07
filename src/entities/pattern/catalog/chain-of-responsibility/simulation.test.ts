import { describe, expect, it } from "vitest";

import {
  falloffTrips,
  ORDER_SAMPLE,
  orderTrips,
} from "@/entities/pattern/catalog/chain-of-responsibility/simulation";

describe("chain-of-responsibility scenes", () => {
  it("pins the drawn order sample: auth first stops anonymous requests at auth", () => {
    const trips = orderTrips("authFirst", ORDER_SAMPLE.from, ORDER_SAMPLE.count);
    expect(trips.map((trip) => trip.status)).toEqual([
      401, 401, 401, 401, 200, 401, 401, 401, 401, 200,
    ]);
    expect(trips.filter((trip) => trip.status === 401).every((trip) => trip.stop === 0)).toBe(true);
  });

  it("pins the drawn order sample: limit first runs out of budget inside it", () => {
    const trips = orderTrips("limitFirst", ORDER_SAMPLE.from, ORDER_SAMPLE.count);
    expect(trips.map((trip) => trip.status)).toEqual([
      401, 401, 401, 401, 429, 429, 429, 429, 429, 429,
    ]);
    expect(trips[4]).toEqual({ alice: true, stop: 0, status: 429 });
  });

  it("lets the unknown path fall off the end unless notFound is there", () => {
    expect(falloffTrips(false)[4]).toEqual({ alice: true, stop: 3, status: undefined });
    expect(falloffTrips(true)[4]).toEqual({ alice: true, stop: 3, status: 404 });
    expect(falloffTrips(true)[0]?.status).toBe(200);
  });
});
