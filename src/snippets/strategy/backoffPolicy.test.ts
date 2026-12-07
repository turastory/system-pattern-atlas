import { describe, expect, it } from "vitest";

import { policyFromConfig, POLICIES, retry } from "@/snippets/strategy/backoffPolicy";

const delays = (policy: (attempt: number) => number) => [1, 2, 3, 4, 9].map(policy);

describe("backoff policies chosen by config", () => {
  it("builds each policy from its name", () => {
    expect(delays(policyFromConfig({ policy: "constant", baseMs: 100, maxMs: 100 }))).toEqual([
      100, 100, 100, 100, 100,
    ]);
    expect(
      delays(policyFromConfig({ policy: "linear", baseMs: 100, stepMs: 50, maxMs: 1000 })),
    ).toEqual([100, 150, 200, 250, 500]);
    expect(
      delays(policyFromConfig({ policy: "exponential", baseMs: 100, factor: 2, maxMs: 1000 })),
    ).toEqual([100, 200, 400, 800, 1000]);
  });

  it("rejects an unknown name and a bad config when the policy is built", () => {
    expect(() => policyFromConfig({ policy: "fibonacci", baseMs: 100, maxMs: 1000 })).toThrow(
      /unknown backoff policy/,
    );
    expect(() =>
      policyFromConfig({ policy: "exponential", baseMs: 100, factor: 1, maxMs: 1000 }),
    ).toThrow(/factor/);
    expect(() => policyFromConfig({ policy: "linear", baseMs: 100, maxMs: 1000 })).toThrow(
      /stepMs/,
    );
  });

  it("lists the policies a config may name", () => {
    expect(Object.keys(POLICIES)).toEqual(["constant", "linear", "exponential"]);
  });

  it("waits between attempts as the policy says, without knowing which policy it is", async () => {
    const waits: number[] = [];
    let calls = 0;
    const result = await retry(
      async () => {
        calls++;
        if (calls < 4) throw new Error("busy");
        return "ok";
      },
      5,
      policyFromConfig({ policy: "exponential", baseMs: 100, factor: 2, maxMs: 1000 }),
      async (ms) => {
        waits.push(ms);
      },
    );
    expect(result).toBe("ok");
    expect(waits).toEqual([100, 200, 400]);
  });
});
