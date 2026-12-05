import { describe, expect, it } from "vitest";

import batch from "@/snippets/dns-failover/route53-failover.json";

/*
 * Checks the change batch against the Route 53 API reference (read 2026-12-06): ResourceRecordSet
 * elements in https://docs.aws.amazon.com/Route53/latest/APIReference/API_ResourceRecordSet.html,
 * Change in .../API_Change.html and ChangeBatch (Comment up to 256 characters) in
 * .../API_ChangeBatch.html. There is no local Route 53 to load it into, so this test is the
 * validation.
 */
const RECORD_SET_ELEMENTS = new Set([
  "Name",
  "Type",
  "AliasTarget",
  "AZAffinity",
  "CidrRoutingConfig",
  "Failover",
  "GeoLocation",
  "GeoProximityLocation",
  "HealthCheckId",
  "MultiValueAnswer",
  "Region",
  "ResourceRecords",
  "SetIdentifier",
  "TrafficPolicyInstanceId",
  "TTL",
  "Weight",
]);
const ACTIONS = new Set(["CREATE", "DELETE", "UPSERT"]);

describe("route53-failover.json", () => {
  const sets = batch.Changes.map((change) => change.ResourceRecordSet);

  it("uses only documented elements and actions", () => {
    expect(Object.keys(batch).sort()).toEqual(["Changes", "Comment"]);
    expect(batch.Comment.length).toBeLessThanOrEqual(256);
    for (const change of batch.Changes) {
      expect(Object.keys(change).sort()).toEqual(["Action", "ResourceRecordSet"]);
      expect(ACTIONS.has(change.Action)).toBe(true);
      for (const key of Object.keys(change.ResourceRecordSet))
        expect(RECORD_SET_ELEMENTS.has(key), key).toBe(true);
    }
  });

  it("pairs one PRIMARY and one SECONDARY record with the same name and type", () => {
    expect(sets.map((set) => set.Failover)).toEqual(["PRIMARY", "SECONDARY"]);
    expect(new Set(sets.map((set) => `${set.Name} ${set.Type}`)).size).toBe(1);
    expect(new Set(sets.map((set) => set.SetIdentifier)).size).toBe(2);
  });

  it("gives each record a health check and a TTL of 60 seconds or less", () => {
    for (const set of sets) {
      expect(set.HealthCheckId).toMatch(/^[0-9a-f-]{36}$/);
      expect(set.TTL).toBeLessThanOrEqual(60);
      expect(set.ResourceRecords).toHaveLength(1);
    }
  });
});
