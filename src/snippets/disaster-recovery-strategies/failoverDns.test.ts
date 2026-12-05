import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import template from "@/snippets/disaster-recovery-strategies/failover-dns.yaml?raw";

/*
 * cfn-lint checks this template in research/verify/disaster-recovery-strategies/verify-config.sh
 * (log: verify-config.log). This test keeps the properties to the documented ones and the values
 * in their documented ranges (CloudFormation Template Reference, read 2026-12-06):
 * https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-properties-route53-healthcheck-healthcheckconfig.html
 * https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-route53-recordset.html
 */
const HEALTH_CHECK_CONFIG = new Set([
  "AlarmIdentifier",
  "ChildHealthChecks",
  "EnableSNI",
  "EndpointType",
  "FailureThreshold",
  "FullyQualifiedDomainName",
  "HealthCheckSourceId",
  "HealthThreshold",
  "InsufficientDataHealthStatus",
  "Inverted",
  "IPAddress",
  "MeasureLatency",
  "Port",
  "Regions",
  "RequestInterval",
  "ResourcePath",
  "RoutingControlArn",
  "SearchString",
  "Type",
]);
const RECORD_SET = new Set([
  "AliasTarget",
  "AZAffinity",
  "CidrRoutingConfig",
  "Comment",
  "Failover",
  "GeoLocation",
  "HealthCheckId",
  "HostedZoneId",
  "HostedZoneName",
  "MultiValueAnswer",
  "Name",
  "Region",
  "ResourceRecords",
  "SetIdentifier",
  "TTL",
  "Type",
  "Weight",
]);

/** CloudFormation short-form tags (!Ref) become plain objects for this test. */
const doc = parse(template, {
  customTags: [{ tag: "!Ref", resolve: (value: string) => ({ Ref: value }) }],
}) as {
  Resources: Record<string, { Type: string; Properties: Record<string, unknown> }>;
};
const resources = Object.values(doc.Resources);
const records = resources.filter((resource) => resource.Type === "AWS::Route53::RecordSet");
const checks = resources.filter((resource) => resource.Type === "AWS::Route53::HealthCheck");

describe("failover-dns.yaml", () => {
  it("uses only documented properties", () => {
    for (const record of records)
      for (const key of Object.keys(record.Properties)) expect(RECORD_SET).toContain(key);
    for (const check of checks) {
      const config = check.Properties.HealthCheckConfig as Record<string, unknown>;
      for (const key of Object.keys(config)) expect(HEALTH_CHECK_CONFIG).toContain(key);
    }
  });

  it("keeps health check timing in the documented ranges", () => {
    for (const check of checks) {
      const config = check.Properties.HealthCheckConfig as Record<string, number>;
      expect(config.RequestInterval).toBeGreaterThanOrEqual(10);
      expect(config.RequestInterval).toBeLessThanOrEqual(30);
      expect(config.FailureThreshold).toBeGreaterThanOrEqual(1);
      expect(config.FailureThreshold).toBeLessThanOrEqual(10);
    }
  });

  it("pairs one PRIMARY and one SECONDARY record, each with a health check and a TTL of 60 s or less", () => {
    expect(records.map((record) => record.Properties.Failover).toSorted()).toEqual([
      "PRIMARY",
      "SECONDARY",
    ]);
    for (const record of records) {
      expect(record.Properties.HealthCheckId).toBeDefined();
      expect(Number(record.Properties.TTL)).toBeLessThanOrEqual(60);
    }
    const ids = records.map((record) => record.Properties.SetIdentifier);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
