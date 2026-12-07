import { describe, expect, it } from "vitest";

import {
  BASE_PARAMS,
  EQUAL,
  inFlightAt,
  peakInFlight,
  percentile,
  remap,
  shares,
  simulate,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/lb-algorithms/simulation";

describe("load balancing simulation", () => {
  it("feeds every policy the same arrivals", () => {
    const arrivals = (policy: typeof BASE_PARAMS.policy) =>
      simulate({ ...BASE_PARAMS, policy }).jobs.map((job) => job.at);
    expect(arrivals("least-request")).toEqual(arrivals("round-robin"));
    expect(arrivals("two-choices")).toEqual(arrivals("random"));
  });

  it("runs a backend's requests on its workers in arrival order", () => {
    const run = simulate(BASE_PARAMS);
    for (const job of run.jobs) {
      const service = BASE_PARAMS.backends[job.backend]?.serviceMs ?? 0;
      expect(job.finish - job.at).toBeGreaterThanOrEqual(service - 0.1);
      expect(inFlightAt(run.jobs, 4, job.at)[job.backend]).toBeGreaterThan(0);
    }
  });

  it("splits round robin evenly and queues on the slow backend", () => {
    const run = simulate(BASE_PARAMS);
    expect(shares(run)).toEqual([141, 141, 141, 141]);
    expect(peakInFlight(run)).toEqual([2, 2, 2, 6]);
    expect(percentile(run.jobs, 0.99)).toBe(87);
    expect(peakInFlight(simulate({ ...BASE_PARAMS, backends: EQUAL }))).toEqual([2, 2, 2, 2]);
  });

  it("sends the slow backend fewer requests with least request and two choices", () => {
    const least = simulate({ ...BASE_PARAMS, policy: "least-request" });
    expect(shares(least)[3]).toBe(72);
    expect(percentile(least.jobs, 0.99)).toBe(40);
    const two = simulate({ ...BASE_PARAMS, policy: "two-choices" });
    expect(shares(two)[3]).toBeLessThan(141);
  });

  it("herds onto one backend with stale counts, less so with two choices", () => {
    const herd = { ...BASE_PARAMS, backends: EQUAL, rate: 400, staleMs: 100 } as const;
    const least = simulate({ ...herd, policy: "least-request" });
    const two = simulate({ ...herd, policy: "two-choices" });
    const roundRobin = simulate({ ...herd, policy: "round-robin" });
    expect(Math.max(...peakInFlight(least))).toBe(26);
    expect(percentile(least.jobs, 0.99)).toBe(112);
    expect(Math.max(...peakInFlight(two))).toBe(14);
    expect(percentile(two.jobs, 0.99)).toBe(49);
    expect(percentile(roundRobin.jobs, 0.99)).toBe(13);
    expect(percentile(simulate({ ...herd, policy: "least-request", staleMs: 0 }).jobs, 0.99)).toBe(
      15,
    );
  });

  it("moves most keys with mod n and about a fifth with the ring", () => {
    const small = remap(60);
    expect(small.modulo.filter(Boolean)).toHaveLength(44);
    expect(small.ring.filter(Boolean)).toHaveLength(12);
  });

  it("replays the thumbnail runs the same way", () => {
    const rr = simulate(THUMBNAIL_SCENARIO.roundRobin, THUMBNAIL_SCENARIO.seed);
    expect(rr).toEqual(simulate(THUMBNAIL_SCENARIO.roundRobin, THUMBNAIL_SCENARIO.seed));
    expect(peakInFlight(rr)[3]).toBe(6);
    const two = simulate(THUMBNAIL_SCENARIO.twoChoices, THUMBNAIL_SCENARIO.seed);
    expect(Math.max(...peakInFlight(two))).toBe(3);
  });
});
