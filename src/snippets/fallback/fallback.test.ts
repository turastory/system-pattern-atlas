import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CallNotPermittedError } from "@/snippets/circuit-breaker/circuitBreaker";
import {
  findHandler,
  TimeoutError,
  withFallback,
  withTimeout,
  type FallbackHandler,
} from "@/snippets/fallback/fallback";

class ServiceUnavailableError extends Error {}
class InvalidAddressError extends Error {}

const FIXED = "3 to 5 days";
const handlers: FallbackHandler<string>[] = [
  { on: TimeoutError, recover: () => FIXED },
  { on: CallNotPermittedError, recover: () => FIXED },
  { on: ServiceUnavailableError, recover: () => FIXED },
];

describe("findHandler", () => {
  it("picks the handler for the closest class", () => {
    class SlowReadError extends TimeoutError {}
    const anyError: FallbackHandler<string> = { on: Error, recover: () => "any" };
    const timeout: FallbackHandler<string> = { on: TimeoutError, recover: () => "timeout" };
    expect(findHandler(new SlowReadError(1), [anyError, timeout])).toBe(timeout);
    expect(findHandler(new RangeError("x"), [anyError, timeout])).toBe(anyError);
  });

  it("finds nothing for an error no handler names, or for a thrown non-error", () => {
    expect(findHandler(new InvalidAddressError("bad zip"), handlers)).toBeUndefined();
    expect(findHandler("boom", handlers)).toBeUndefined();
  });
});

describe("withFallback", () => {
  it("returns the call's value when it succeeds", async () => {
    await expect(withFallback(async () => "tomorrow", handlers)).resolves.toBe("tomorrow");
  });

  it("returns the fallback for a timeout, an open breaker and an outage", async () => {
    for (const error of [
      new TimeoutError(600),
      new CallNotPermittedError("OPEN"),
      new ServiceUnavailableError("503"),
    ]) {
      await expect(withFallback(() => Promise.reject(error), handlers)).resolves.toBe(FIXED);
    }
  });

  it("throws an error no handler names, so bad input still reaches the caller", async () => {
    const call = () => Promise.reject(new InvalidAddressError("bad zip"));
    await expect(withFallback(call, handlers)).rejects.toBeInstanceOf(InvalidAddressError);
  });
});

describe("withTimeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects with TimeoutError and aborts the call after the limit", async () => {
    let aborted = false;
    const result = withTimeout(
      (signal) =>
        new Promise<string>(() => {
          signal.addEventListener("abort", () => {
            aborted = true;
          });
        }),
      600,
    );
    const failed = expect(result).rejects.toBeInstanceOf(TimeoutError);
    await vi.advanceTimersByTimeAsync(600);
    await failed;
    expect(aborted).toBe(true);
  });

  it("falls back after the timeout when combined with withFallback", async () => {
    const slow = () => withTimeout(() => new Promise<string>(() => {}), 600);
    const result = withFallback(slow, handlers);
    await vi.advanceTimersByTimeAsync(600);
    await expect(result).resolves.toBe(FIXED);
  });
});
