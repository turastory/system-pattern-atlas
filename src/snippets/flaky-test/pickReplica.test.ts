import { describe, expect, it } from "vitest";

import { pickReplica, seeded } from "@/snippets/flaky-test/pickReplica";

const replicas = Array.from({ length: 20 }, (_, i) => `replica-${i}`);

describe("flaky-test pickReplica", () => {
  it("returns the first and last replica at both ends of random()", () => {
    expect(pickReplica(replicas, () => 0)).toBe("replica-0");
    expect(pickReplica(replicas, () => 0.999_999)).toBe("replica-19");
  });

  it("returns a replica for 10,000 seeded draws, the same ones every run", () => {
    const random = seeded(42);
    const picks = Array.from({ length: 10_000 }, () => pickReplica(replicas, random));
    expect(picks.every((pick) => pick !== undefined)).toBe(true);
    const again = seeded(42);
    expect(Array.from({ length: 5 }, () => pickReplica(replicas, again))).toEqual(
      picks.slice(0, 5),
    );
  });

  it("returns undefined for no replicas", () => {
    expect(pickReplica([], () => 0.5)).toBeUndefined();
  });
});
