import { describe, expect, it } from "vitest";

import {
  answerOf,
  clientRequests,
  count,
  originCalls,
  RC_RUNS,
  recorded,
  RUN,
  runTimeAt,
  SCENE_TIMING,
  THUMBNAIL_SCENARIO,
  waitedAtLeast,
} from "@/entities/pattern/catalog/request-coalescing/simulation";

describe("request-coalescing scenes", () => {
  it("sends every request to the origin without coalescing, and one with the Group", () => {
    expect(clientRequests(RUN.none)).toHaveLength(50);
    expect(originCalls(RUN.none)).toHaveLength(50);
    expect(originCalls(RUN.coalesce)).toHaveLength(1);
    expect(count(clientRequests(RUN.coalesce), "joined")).toBe(49);
    expect(Math.round(Number(recorded(RUN.none, "max_latency_ms", "client").value))).toBe(245);
    expect(Math.round(Number(recorded(RUN.coalesce, "max_latency_ms", "client").value))).toBe(213);
  });

  it("makes everyone wait for one slow leader, and MaxAge starts fresh calls", () => {
    expect(originCalls(RUN.slowLeader)).toHaveLength(1);
    expect(clientRequests(RUN.slowLeader)).toHaveLength(39);
    expect(waitedAtLeast(RUN.slowLeader, 1000)).toBe(30);
    const atOne = clientRequests(RUN.slowLeader).find((r) => Math.round(r.sent / 100) === 10)!;
    expect(atOne.latency).toBeGreaterThan(2000);

    expect(originCalls(RUN.maxAge)).toHaveLength(10);
    const late = clientRequests(RUN.maxAge).filter((r) => r.sent >= 600);
    expect(Math.max(...late.map((r) => r.latency))).toBeLessThan(217);
    const early = clientRequests(RUN.maxAge).filter((r) => r.sent < 600);
    expect(early).toHaveLength(15);
    expect(early.every((r) => r.latency > 2500 && r.latency < 3010)).toBe(true);
  });

  it("gives one failure to every joined request; later requests start over", () => {
    const requests = clientRequests(RUN.error);
    expect(requests.filter((r) => r.sent < 100 && r.answer === "error")).toHaveLength(50);
    expect(requests.filter((r) => r.sent >= 300 && r.status === 200)).toHaveLength(10);
    expect(originCalls(RUN.error).map((c) => c.isOk)).toEqual([false, true]);
  });

  it("coalesces per instance, and across instances through nginx", () => {
    expect(originCalls(RUN.instances)).toHaveLength(4);
    expect(originCalls(RUN.nginxLock)).toHaveLength(1);
    expect(waitedAtLeast(RUN.nginxLock, 500)).toBe(36);
    expect(Number(recorded(RUN.nginxLock, "max_latency_ms", "client").value)).toBeLessThan(530);
    const timeout = clientRequests(RUN.lockTimeout);
    expect(originCalls(RUN.lockTimeout)).toHaveLength(20);
    expect(timeout.filter((r) => r.latency > 1000 && r.latency < 1300)).toHaveLength(19);
  });

  it("names answers and plays every run within the loop", () => {
    expect(answerOf(502, "joined")).toBe("error");
    expect(answerOf(200, "leader")).toBe("own");
    expect(answerOf(200, "joined")).toBe("joined");
    for (const scene of Object.values(RC_RUNS)) {
      expect(runTimeAt(scene, SCENE_TIMING.playMs + 1)).toBe(scene.endMs);
      for (const r of scene.requests)
        expect(r.sent + r.latency, scene.id).toBeLessThan(scene.endMs);
      for (const c of scene.calls) expect(c.to, scene.id).toBeLessThan(scene.endMs);
    }
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
