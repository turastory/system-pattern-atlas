import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  NOISY,
  PROTECTED_PARAMS,
  replay,
  TENANTS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/noisy-neighbor/simulation";
import { dealHand, flowHash } from "@/snippets/noisy-neighbor/fairQueue";

/** Hands dealt by Kubernetes' own shufflesharding.Dealer (research/verify/noisy-neighbor/run.sh). */
const DEALT = resolve(process.cwd(), "../research/verify/noisy-neighbor/dealer.tsv");

describe("fairQueue.ts deals the hands Kubernetes deals", () => {
  it("matches every row of dealer.tsv", () => {
    const [, ...lines] = readFileSync(DEALT, "utf8").trimEnd().split("\n");
    expect(lines).toHaveLength(26);
    for (const line of lines) {
      const [, flow = "", hash = "", deck = "", hand = "", cards = ""] = line.split("\t");
      if (flow !== "") expect(flowHash(flow)).toBe(BigInt(hash));
      expect(dealHand(BigInt(hash), Number(deck), Number(hand)).join(",")).toBe(cards);
    }
  });
});

describe("noisy neighbor simulation", () => {
  it("serves every tenant in one service time before the trigger", () => {
    const simulation = replay(1990);
    expect(simulation.phase()).toBe("steady");
    expect(simulation.quietMaxLatency(0, 2000)).toBe(100);
    expect(simulation.totals(0, 2000)[NOISY].maxLatencyMs).toBe(100);
  });

  it("thumbnail still frame: tenant-a fills the shared queue and quiet tenants wait and get 429s", () => {
    const simulation = replay(THUMBNAIL_SCENARIO.stillAtMs);
    expect(simulation.phase()).toBe("spreading");
    const [queue] = simulation.queueViews();
    expect(queue!.waiting).toHaveLength(50);
    expect(queue!.waiting.filter((wait) => wait.tenant === NOISY).length).toBeGreaterThan(40);
    expect(simulation.seats()).toEqual([NOISY, NOISY, NOISY, NOISY]);
    expect(simulation.quietMaxLatency(4000, 6000)).toBe(1360);
    expect(simulation.quietRejected(4000, 6000)).toBe(38);
  });

  it("keeps quiet tenants near their service time with the config example (queues=8, handSize=2)", () => {
    const simulation = replay(12_000, PROTECTED_PARAMS);
    expect(simulation.phase()).toBe("contained");
    expect(simulation.quietMaxLatency(2000, 12_000)).toBe(240);
    expect(simulation.quietRejected(2000, 12_000)).toBe(0);
    // tenant-a alone waits, and its queues fill up.
    expect(simulation.totals(10_000, 12_000)[NOISY]).toMatchObject({ rejected: 82 });
    expect(simulation.totals(10_000, 12_000)[NOISY].maxLatencyMs).toBe(5400);
  });

  it("deals hands that share at most one queue with tenant-a", () => {
    const hands = replay(0, PROTECTED_PARAMS).hands();
    expect(hands[NOISY]).toEqual([0, 3]);
    const sharing = TENANTS.filter(
      (tenant) => tenant !== NOISY && hands[tenant].some((queue) => hands[NOISY].includes(queue)),
    );
    expect(sharing).toEqual(["tenant-b", "tenant-f", "tenant-h"]);
    for (const tenant of sharing)
      expect(hands[tenant].every((queue) => hands[NOISY].includes(queue))).toBe(false);
  });

  it("lets tenant-a take more of the server with a larger hand", () => {
    const simulation = replay(12_000, { ...DEFAULT_PARAMS, queues: 8, handSize: 4 });
    expect(simulation.phase()).toBe("spreading");
    expect(simulation.quietMaxLatency(10_000, 12_000)).toBe(1540);
    expect(simulation.totals(10_000, 12_000)[NOISY].ok).toBe(42);
    expect(replay(12_000, PROTECTED_PARAMS).totals(10_000, 12_000)[NOISY].ok).toBe(38);
  });

  it("replays the same run", () => {
    expect(replay(9000).totals()).toEqual(replay(9000).totals());
  });
});
