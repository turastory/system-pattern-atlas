import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/token-bucket/api-gateway.yaml?raw";
import { PLAN } from "@/entities/pattern/catalog/token-bucket/simulation";

/*
 * cfn-lint checks this template against the CloudFormation resource specification in
 * research/verify/token-bucket/run.sh. This test keeps it in line with the simulation and checks
 * the throttle fields against the docs (read 2026-12-03):
 * https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-properties-apigateway-usageplan-throttlesettings.html
 * (BurstLimit: Integer, minimum 0; RateLimit: Number, minimum 0) and
 * https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html
 * (per-client limits can't be higher than the per-account limits).
 */

interface Resource {
  Type: string;
  Properties: Record<string, unknown>;
}

const doc = parse(config) as { Resources: Record<string, Resource> };
const ofType = (type: string) => Object.values(doc.Resources).filter((r) => r.Type === type);

describe("token bucket api-gateway.yaml", () => {
  const [plan] = ofType("AWS::ApiGateway::UsagePlan");
  const throttle = plan?.Properties.Throttle as { RateLimit: number; BurstLimit: number };

  it("gives each API key the bucket the simulation runs", () => {
    expect({ rateLimit: throttle.RateLimit, burstLimit: throttle.BurstLimit }).toEqual(PLAN);
  });

  it("uses an integer burst and non-negative limits", () => {
    expect(Number.isInteger(throttle.BurstLimit)).toBe(true);
    expect(throttle.BurstLimit).toBeGreaterThanOrEqual(0);
    expect(throttle.RateLimit).toBeGreaterThanOrEqual(0);
  });

  it("keeps the per-client bucket under the stage's method bucket and the account default", () => {
    const [stage] = ofType("AWS::ApiGateway::Stage");
    const [method] = stage?.Properties.MethodSettings as {
      ThrottlingRateLimit: number;
      ThrottlingBurstLimit: number;
    }[];
    expect(throttle.RateLimit).toBeLessThanOrEqual(method!.ThrottlingRateLimit);
    expect(throttle.BurstLimit).toBeLessThanOrEqual(method!.ThrottlingBurstLimit);
    // Account default per Region: 10,000 requests per second, bucket capacity 5,000.
    expect(method!.ThrottlingRateLimit).toBeLessThanOrEqual(10_000);
    expect(method!.ThrottlingBurstLimit).toBeLessThanOrEqual(5_000);
  });

  it("requires an API key, so the usage plan can tell clients apart", () => {
    const [method] = ofType("AWS::ApiGateway::Method");
    expect(method?.Properties.ApiKeyRequired).toBe(true);
    expect(ofType("AWS::ApiGateway::UsagePlanKey")).toHaveLength(1);
  });
});
