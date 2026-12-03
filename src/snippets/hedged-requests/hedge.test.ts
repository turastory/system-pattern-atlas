import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HedgeBudget, hedged, type SendAttempt } from "@/snippets/hedged-requests/hedge";

/** A fake backend: attempt n answers after `delays[n - 1]` ms, or fails with `errors[n - 1]`. */
function backend(delays: readonly number[], errors: readonly (string | null)[] = []) {
  const sent: number[] = [];
  const aborted: number[] = [];
  const send: SendAttempt<string> = (signal, attempt) => {
    sent.push(attempt);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => {
          const error = errors[attempt - 1];
          if (error) reject(new Error(error));
          else resolve(`reply ${attempt}`);
        },
        delays[attempt - 1],
      );
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        aborted.push(attempt);
      });
    });
  };
  return { send, sent, aborted };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("hedged", () => {
  it("sends no copy when the first attempt answers before hedgingDelay", async () => {
    const { send, sent } = backend([50]);
    const result = hedged(send, { maxAttempts: 2, hedgingDelayMs: 100 });
    await vi.advanceTimersByTimeAsync(50);
    await expect(result).resolves.toBe("reply 1");
    expect(sent).toEqual([1]);
  });

  it("sends a copy after hedgingDelay, takes the first answer and cancels the other", async () => {
    const { send, sent, aborted } = backend([1000, 40]);
    const result = hedged(send, { maxAttempts: 2, hedgingDelayMs: 100 });
    await vi.advanceTimersByTimeAsync(140);
    await expect(result).resolves.toBe("reply 2");
    expect(sent).toEqual([1, 2]);
    expect(aborted).toEqual([1]);
  });

  it("spaces copies hedgingDelay apart, up to maxAttempts", async () => {
    const { send, sent } = backend([1000, 1000, 1000, 10]);
    void hedged(send, { maxAttempts: 3, hedgingDelayMs: 100 });
    await vi.advanceTimersByTimeAsync(99);
    expect(sent).toEqual([1]);
    await vi.advanceTimersByTimeAsync(1);
    expect(sent).toEqual([1, 2]);
    await vi.advanceTimersByTimeAsync(100);
    expect(sent).toEqual([1, 2, 3]);
    await vi.advanceTimersByTimeAsync(500);
    expect(sent).toEqual([1, 2, 3]);
  });

  it("sends every copy at once with a hedgingDelay of 0", async () => {
    const { send, sent } = backend([30, 20, 10]);
    const result = hedged(send, { maxAttempts: 3, hedgingDelayMs: 0 });
    expect(sent).toEqual([1, 2, 3]);
    await vi.advanceTimersByTimeAsync(10);
    await expect(result).resolves.toBe("reply 3");
  });

  it("sends the next copy at once after a non-fatal error", async () => {
    const { send, sent } = backend([10, 20], ["UNAVAILABLE"]);
    const result = hedged(send, {
      maxAttempts: 2,
      hedgingDelayMs: 500,
      isNonFatal: (error) => (error as Error).message === "UNAVAILABLE",
    });
    await vi.advanceTimersByTimeAsync(10);
    expect(sent).toEqual([1, 2]);
    await vi.advanceTimersByTimeAsync(20);
    await expect(result).resolves.toBe("reply 2");
  });

  it("returns a fatal error at once and cancels the other copies", async () => {
    const { send, aborted } = backend([1000, 50], [null, "INVALID_ARGUMENT"]);
    const result = hedged(send, { maxAttempts: 2, hedgingDelayMs: 100 });
    const failed = expect(result).rejects.toThrow("INVALID_ARGUMENT");
    await vi.advanceTimersByTimeAsync(150);
    await failed;
    expect(aborted).toEqual([1]);
  });

  it("returns the last error when every copy failed", async () => {
    const { send } = backend([10, 10], ["UNAVAILABLE", "UNAVAILABLE"]);
    const result = hedged(send, { maxAttempts: 2, hedgingDelayMs: 100, isNonFatal: () => true });
    const failed = expect(result).rejects.toThrow("UNAVAILABLE");
    await vi.advanceTimersByTimeAsync(30);
    await failed;
  });
});

describe("HedgeBudget", () => {
  it("allows one extra copy per 1 / maxExtraLoad requests", () => {
    const budget = new HedgeBudget({ maxExtraLoad: 0.1, maxBalance: 2 });
    const allowed: boolean[] = [];
    for (let request = 0; request < 30; request += 1) {
      budget.onRequest();
      allowed.push(budget.tryHedge());
    }
    expect(allowed.filter(Boolean)).toHaveLength(3);
  });

  it("keeps at most maxBalance of unused allowance", () => {
    const budget = new HedgeBudget({ maxExtraLoad: 0.1, maxBalance: 2 });
    for (let request = 0; request < 1000; request += 1) budget.onRequest();
    expect(budget.balance).toBe(2);
    expect([budget.tryHedge(), budget.tryHedge(), budget.tryHedge()]).toEqual([true, true, false]);
  });

  it("stops the hedges of a call when the budget is empty", async () => {
    const { send, sent } = backend([300, 10]);
    const budget = new HedgeBudget({ maxExtraLoad: 0.1, maxBalance: 2 });
    const result = hedged(send, { maxAttempts: 2, hedgingDelayMs: 100 }, budget);
    await vi.advanceTimersByTimeAsync(300);
    await expect(result).resolves.toBe("reply 1");
    expect(sent).toEqual([1]);
  });
});
