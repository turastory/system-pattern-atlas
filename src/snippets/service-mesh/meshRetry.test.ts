import { describe, expect, it } from "vitest";

import {
  callThrough,
  RETRY_ON_5XX,
  withRetries,
  worstCaseAttempts,
} from "@/snippets/service-mesh/meshRetry";

const twice = { numRetries: 2, retryOn: RETRY_ON_5XX };
const never = { numRetries: 0, retryOn: RETRY_ON_5XX };
const answers = (...statuses: number[]) => {
  let i = 0;
  return () => statuses[Math.min(i++, statuses.length - 1)] ?? 0;
};

describe("sidecar retries", () => {
  it("stops at the first answer that is not retryable", () => {
    expect(withRetries(twice, answers(503, 200))).toEqual({ status: 200, attempts: 2 });
    expect(withRetries(twice, answers(404))).toEqual({ status: 404, attempts: 1 });
  });

  it("gives up after num_retries extra attempts", () => {
    expect(withRetries(twice, answers(503))).toEqual({ status: 503, attempts: 3 });
    expect(withRetries(never, answers(503))).toEqual({ status: 503, attempts: 1 });
  });

  it("hides a single failure from the app when the sidecar retries", () => {
    const result = callThrough([never, twice], answers(503, 200));
    expect(result).toEqual({ status: 200, attemptsPerLayer: [1, 2], atServer: 2 });
  });

  it("multiplies retries across layers when the server keeps failing", () => {
    const result = callThrough([twice, twice], answers(503));
    expect(result.atServer).toBe(9);
    expect(result.attemptsPerLayer).toEqual([3, 9]);
    expect(worstCaseAttempts([twice, twice])).toBe(9);
    expect(worstCaseAttempts([twice, twice, twice])).toBe(27);
  });
});
