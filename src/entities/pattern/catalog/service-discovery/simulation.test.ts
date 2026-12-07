import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/service-discovery/recordedRuns";
import {
  A,
  after,
  B,
  C,
  caseOf,
  CHECK_INTERVAL_MS,
  CHECK_TIMEOUT_MS,
  droppedBAt,
  eventAt,
  isOk,
  listAt,
  modelNextIndex,
  modelTarget,
  outcomeOf,
  SCENE_IDS,
  SERVICE_TTL_S,
} from "@/entities/pattern/catalog/service-discovery/simulation";

describe("service discovery recorded runs", () => {
  it("sends 20 requests a second through every run", () => {
    for (const rc of RECORDED.cases) {
      const span = (rc.requests.at(-1)?.[0] ?? 0) - (rc.requests[0]?.[0] ?? 0);
      expect(rc.requests.length).toBeGreaterThan((span / 50) * 0.95);
    }
  });

  it("sends each request where the snippet's round robin over the client's list says", () => {
    for (const rc of RECORDED.cases) {
      const ok = rc.requests.filter(isOk);
      const matches = ok.filter((request) => listAt(rc, request[0]).includes(request[1]));
      expect(matches.length / ok.length).toBeGreaterThan(0.98);
      expect(modelTarget(listAt(rc, -500), 3)).toBe(B);
    }
  });

  it("lags behind the registry by at most the DNS TTL, and follows blocking queries at once", () => {
    const dns = caseOf(RECORDED, "dns");
    expect(droppedBAt(dns.consul)).toBeLessThan(500);
    expect(droppedBAt(dns.lists)).toBeLessThanOrEqual(SERVICE_TTL_S * 1000);
    expect(droppedBAt(caseOf(RECORDED, "watch").lists)).toBeLessThan(200);
  });

  it("drops a crashed instance within one check interval plus its timeout", () => {
    const crash = caseOf(RECORDED, "crash");
    expect(droppedBAt(crash.lists)).toBeLessThanOrEqual(CHECK_INTERVAL_MS + CHECK_TIMEOUT_MS);
    expect(
      after(crash)
        .filter((request) => request[1] === A)
        .every(isOk),
    ).toBe(true);
  });

  it("never sends to b after it was deregistered first", () => {
    const drain = caseOf(RECORDED, "drain");
    const dropped = droppedBAt(drain.lists) ?? 0;
    expect(
      drain.requests.filter((request) => request[0] > dropped + 50 && request[1] === B),
    ).toEqual([]);
    expect(eventAt(drain, "kill b")).toBeGreaterThan(dropped);
    expect(after(drain).some((request) => request[1] === C)).toBe(false);
  });

  it("applies Consul's index rules", () => {
    expect(modelNextIndex(5, 9)).toBe(9);
    expect(modelNextIndex(9, 5)).toBe(1);
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).not.toContain("unexpected");
  });
});
