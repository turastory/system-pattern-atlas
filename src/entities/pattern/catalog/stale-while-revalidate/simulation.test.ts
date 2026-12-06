import { describe, expect, it } from "vitest";

import {
  answerOf,
  clientRequests,
  errorCount,
  originRequests,
  RUN,
  runTimeAt,
  SCENE_TIMING,
  slowCount,
  SWR_RUNS,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/stale-while-revalidate/simulation";

const burstAnswers = (run: string) => clientRequests(run).slice(1);

describe("stale-while-revalidate scenes", () => {
  it("makes requests wait for the origin after expiry with max-age alone", () => {
    expect(clientRequests(RUN.plain)).toHaveLength(33);
    expect(slowCount(RUN.plain)).toBe(8);
    expect(originRequests(RUN.plain)).toHaveLength(8);
    expect(clientRequests(RUN.plain).filter((r) => r.cache === "EXPIRED")).toHaveLength(4);
  });

  it("sends every request of a burst to the origin, with or without the lock", () => {
    expect(originRequests(RUN.burst)).toHaveLength(21);
    expect(originRequests(RUN.burstLock)).toHaveLength(21);
    expect(burstAnswers(RUN.burstLock).every((r) => r.cache === "EXPIRED")).toBe(true);
    expect(originRequests(RUN.coldLock)).toHaveLength(1);
    expect(slowCount(RUN.coldLock)).toBe(20);
  });

  it("answers from the stale copy and refreshes once with stale-while-revalidate", () => {
    expect(slowCount(RUN.swr)).toBe(4);
    expect(originRequests(RUN.swr)).toHaveLength(6);
    const burst = burstAnswers(RUN.swrBurst);
    expect(burst.every((r) => r.answer === "stale" && r.latency < 30)).toBe(true);
    expect(originRequests(RUN.swrBurst)).toHaveLength(2);
  });

  it("holds requests on a reused connection during nginx's background update", () => {
    const held = clientRequests(RUN.swrKeepalive).filter(
      (r) => r.latency >= 500 && r.cache === "HIT",
    );
    expect(held).toHaveLength(2);
    for (const r of held) expect(Math.round(r.latency / 10) / 100).toBe(0.56);
  });

  it("waits again past the window", () => {
    const [, late] = clientRequests(RUN.pastWindow);
    expect(late).toMatchObject({ cache: "EXPIRED", answer: "origin" });
    expect(Math.round(late!.latency)).toBe(809);
  });

  it("covers a dropped connection with stale-if-error but not a 500", () => {
    expect(errorCount(RUN.staleIfError)).toBe(0);
    expect(errorCount(RUN.errorPlain)).toBe(9);
    expect(errorCount(RUN.sie500)).toBe(6);
    const longest = Math.max(...clientRequests(RUN.staleIfError).map((r) => r.latency));
    expect((longest / 1000).toFixed(1)).toBe("1.6");
    expect(SWR_RUNS.staleIfError.failAt).toBeGreaterThan(1000);
  });

  it("names answers and plays every run within the loop", () => {
    expect(answerOf(200, "UPDATING")).toBe("stale");
    expect(answerOf(502, "EXPIRED")).toBe("error");
    expect(answerOf(200, "MISS")).toBe("origin");
    for (const scene of Object.values(SWR_RUNS)) {
      expect(runTimeAt(scene, SCENE_TIMING.playMs + 1)).toBe(scene.endMs);
      for (const r of scene.requests)
        expect(r.sent + r.latency, scene.id).toBeLessThan(scene.endMs);
    }
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
