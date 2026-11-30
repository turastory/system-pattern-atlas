import { describe, expect, it } from "vitest";

import {
  CallNotPermittedError,
  CircuitBreaker,
  type CircuitBreakerConfig,
} from "@/snippets/circuit-breaker/circuitBreaker";

const config: CircuitBreakerConfig = {
  failureRateThreshold: 50,
  slidingWindowSize: 4,
  minimumNumberOfCalls: 4,
  waitDurationInOpenStateMs: 1000,
  permittedNumberOfCallsInHalfOpenState: 2,
};

function setup(overrides: Partial<CircuitBreakerConfig> = {}) {
  let time = 0;
  const breaker = new CircuitBreaker({ ...config, ...overrides }, () => time);
  const call = (failed: boolean) => {
    if (!breaker.tryAcquirePermission()) return "rejected";
    if (failed) breaker.onError();
    else breaker.onSuccess();
    return failed ? "failure" : "success";
  };
  return { breaker, call, advance: (ms: number) => (time += ms) };
}

describe("CircuitBreaker", () => {
  it("does not judge the failure rate before the minimum number of calls", () => {
    const { breaker, call } = setup();
    for (let index = 0; index < 3; index += 1) call(true);
    expect(breaker.getFailureRate()).toBe(-1);
    expect(breaker.getState()).toBe("CLOSED");
  });

  it("opens when the failure rate is equal to the threshold", () => {
    const { breaker, call } = setup();
    call(false);
    call(false);
    call(true);
    expect(breaker.getState()).toBe("CLOSED");
    call(true);
    expect(breaker.getFailureRate()).toBe(-1); // the new OPEN state starts with an empty window
    expect(breaker.getState()).toBe("OPEN");
  });

  it("only counts the last slidingWindowSize calls", () => {
    const { breaker, call } = setup();
    call(true);
    for (let index = 0; index < 4; index += 1) call(false);
    expect(breaker.getOutcomes()).toEqual([false, false, false, false]);
    expect(breaker.getState()).toBe("CLOSED");
  });

  it("rejects calls while OPEN, then lets trial calls through after the wait", () => {
    const { breaker, call, advance } = setup();
    for (let index = 0; index < 4; index += 1) call(true);
    expect(call(false)).toBe("rejected");
    advance(999);
    expect(call(false)).toBe("rejected");
    advance(1);
    expect(breaker.getState()).toBe("OPEN"); // moves on the next call, not on a timer
    expect(call(false)).toBe("success");
    expect(breaker.getState()).toBe("HALF_OPEN");
  });

  it("closes when the trial calls are below the threshold", () => {
    const { breaker, call, advance } = setup();
    for (let index = 0; index < 4; index += 1) call(true);
    advance(1000);
    call(false);
    call(false);
    expect(breaker.getState()).toBe("CLOSED");
    expect(breaker.getOutcomes()).toEqual([]);
  });

  it("opens again when the trial calls fail, and rejects calls beyond the permitted trials", () => {
    const { breaker, call, advance } = setup({ minimumNumberOfCalls: 10 });
    for (let index = 0; index < 4; index += 1) call(true);
    advance(1000);
    expect(breaker.tryAcquirePermission()).toBe(true);
    expect(breaker.tryAcquirePermission()).toBe(true);
    expect(breaker.tryAcquirePermission()).toBe(false); // both trials are still in flight
    breaker.onError();
    expect(breaker.getState()).toBe("HALF_OPEN");
    breaker.onError();
    expect(breaker.getState()).toBe("OPEN");
  });

  it("run() throws CallNotPermittedError without calling the function while OPEN", async () => {
    const { breaker } = setup();
    const fail = () => Promise.reject(new Error("down"));
    for (let index = 0; index < 4; index += 1) await breaker.run(fail).catch(() => undefined);
    let called = false;
    await expect(
      breaker.run(async () => {
        called = true;
      }),
    ).rejects.toBeInstanceOf(CallNotPermittedError);
    expect(called).toBe(false);
  });
});
