import { describe, expect, it } from "vitest";

import { grown, litCount, travel } from "@/entities/pattern/catalog/proxy/stage";

describe("proxy stage", () => {
  it("lights nothing before the start and everything by the end", () => {
    expect(litCount(6, 0.05)).toBe(0);
    expect(litCount(6, 0.1)).toBe(1);
    expect(litCount(6, 0.8)).toBe(6);
  });

  it("grows bars from 0 to 1", () => {
    expect(grown(0)).toBe(0);
    expect(grown(1)).toBe(1);
  });

  it("places a packet only while it travels", () => {
    expect(travel(0.1, 0.2, 0.4)).toBeUndefined();
    expect(travel(0.3, 0.2, 0.4)).toBeCloseTo(0.5);
    expect(travel(0.5, 0.2, 0.4)).toBeUndefined();
  });
});
