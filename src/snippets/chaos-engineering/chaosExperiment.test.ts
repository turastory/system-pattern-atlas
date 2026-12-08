import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  AbortMonitor,
  assign,
  callWithFallback,
  fnv1a32,
  judge,
  p99,
} from "@/snippets/chaos-engineering/chaosExperiment";

const steady = { minSuccess: 0.995, maxP99Ms: 250 };
const healthy = { requests: 300, ok: 300, p99Ms: 57 };

// Vitest runs from site/; the lab's recorded runs are copied under evidence/.
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/chaos-engineering/results.tsv"),
  "utf8",
);

afterEach(() => {
  vi.useRealTimers();
});

describe("chaos-engineering chaosExperiment.ts", () => {
  it("hashes like Go's FNV-1a", () => {
    expect(fnv1a32("")).toBe(0x811c9dc5);
    expect(fnv1a32("a")).toBe(0xe40c292c);
  });

  it("puts the lab's users in the same groups as experiment.go", () => {
    const users = Array.from({ length: 1000 }, (_, i) => `user-${String(i).padStart(4, "0")}`);
    const count = (group: string) => users.filter((user) => assign(user, 5) === group).length;
    // The lab sends 6000 requests round robin over these 1000 users: 6 per user.
    expect(results).toContain(`exp_n=${count("experiment") * 6} `);
    expect(results).toContain(`ctl_n=${count("control") * 6} `);
    expect(users.some((user) => assign(user, 60) === "control")).toBe(false);
  });

  it("disproves the hypothesis only when the control group stays steady", () => {
    expect(judge(steady, healthy, { requests: 276, ok: 276, p99Ms: 152 })).toBe("holds");
    expect(judge(steady, healthy, { requests: 276, ok: 0, p99Ms: 1000 })).toBe("disproved");
    expect(judge(steady, healthy, { requests: 276, ok: 276, p99Ms: 1000 })).toBe("disproved");
    expect(judge(steady, healthy, { requests: 276, ok: 0, p99Ms: 2 })).toBe("disproved");
    expect(
      judge(steady, { requests: 300, ok: 18, p99Ms: 1000 }, { requests: 276, ok: 0, p99Ms: 1000 }),
    ).toBe("inconclusive");
  });

  it("aborts after failureThreshold bad checks in a row", () => {
    const monitor = new AbortMonitor(0.95, 3);
    const bad = { requests: 5, ok: 0 };
    const good = { requests: 5, ok: 5 };
    expect([bad, bad, good, bad, bad, bad].map((window) => monitor.check(window))).toEqual([
      false,
      false,
      false,
      false,
      false,
      true,
    ]);
  });

  it("takes the nearest rank for p99", () => {
    expect(p99(Array.from({ length: 150 }, (_, i) => i + 1))).toBe(149);
    expect(p99([])).toBe(0);
  });

  it("answers with the fallback when the dependency is slower than the timeout", async () => {
    vi.useFakeTimers();
    const slow = (signal: AbortSignal) =>
      new Promise<string[]>((done) => {
        const timer = setTimeout(() => done(["for you"]), 2_000);
        signal.addEventListener("abort", () => clearTimeout(timer));
      });
    const answer = callWithFallback(slow, 150, ["bestsellers"]);
    await vi.advanceTimersByTimeAsync(150);
    await expect(answer).resolves.toEqual({ value: ["bestsellers"], degraded: true });

    const fast = callWithFallback(async () => ["for you"], 150, ["bestsellers"]);
    await expect(fast).resolves.toEqual({ value: ["for you"], degraded: false });

    const failing = callWithFallback(() => Promise.reject(new Error("503")), 150, ["bestsellers"]);
    await expect(failing).resolves.toEqual({ value: ["bestsellers"], degraded: true });
  });
});
