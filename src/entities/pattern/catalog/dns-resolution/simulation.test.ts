import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/dns-resolution/recordedRuns";
import {
  A,
  B,
  firstAt,
  lookupOf,
  modelCandidates,
  modelNegativeTtl,
  namesAsked,
  outcomeOf,
  perServer,
  SCENE_IDS,
  upstreamOf,
} from "@/entities/pattern/catalog/dns-resolution/simulation";

describe("dns resolution recorded runs", () => {
  it("walks root, TLD and authoritative server once each in order on a cold lookup", () => {
    const roles = upstreamOf(RECORDED, "cold").map((query) => query[1]);
    expect(roles.at(0)).toBe(0);
    expect(roles.at(-1)).toBe(2);
    expect(perServer(RECORDED, "cold").every((count) => count > 0)).toBe(true);
    expect(upstreamOf(RECORDED, "cold").at(-1)?.[2]).toBe("api.app.test A");
  });

  it("answers again from the cache and asks only the zone's server for a sibling name", () => {
    expect(upstreamOf(RECORDED, "warm")).toEqual([]);
    expect(perServer(RECORDED, "sibling")).toEqual([0, 0, 1]);
  });

  it("keeps the old answer for at most the TTL after the change", () => {
    const { stale } = RECORDED;
    expect(stale.resolver.filter((poll) => poll[0] < 0).every((poll) => poll[1] === A)).toBe(true);
    const flip = firstAt(stale.resolver, B) ?? Infinity;
    expect(flip).toBeLessThanOrEqual(stale.ttl * 1000);
    expect(stale.resolver.filter((poll) => poll[0] >= flip).every((poll) => poll[1] === B)).toBe(
      true,
    );
  });

  it("keeps NXDOMAIN for the negative TTL the snippet computes from the SOA", () => {
    const { negative } = RECORDED;
    expect(modelNegativeTtl(RECORDED)).toBe(10);
    const flip = firstAt(negative.resolver, 1) ?? 0;
    expect(Math.abs(flip - (negative.first[0] + 10_000))).toBeLessThan(1_000);
    expect(negative.resolver.find((poll) => poll[0] < 0)?.[2]).toBeLessThanOrEqual(10);
  });

  it("asks for the names the snippet's search rule predicts, in that order", () => {
    for (const tool of ["go", "glibc"])
      for (const name of ["api.app.test", "api.app.test."]) {
        expect(namesAsked(lookupOf(RECORDED, tool, name))).toEqual(modelCandidates(name));
      }
  });

  it("ends every scene as its chapter says", () => {
    expect(SCENE_IDS.map((scene) => outcomeOf(RECORDED, scene))).not.toContain("unexpected");
  });
});
