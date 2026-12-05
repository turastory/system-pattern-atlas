import { describe, expect, it } from "vitest";

import raw from "@/snippets/bad-config-push/appconfig-deployment-strategy.json?raw";

/*
 * Request body of AWS AppConfig CreateDeploymentStrategy: field names, required fields, valid
 * ranges and values, from the API reference (read 2026-12-05):
 * https://docs.aws.amazon.com/appconfig/2019-10-09/APIReference/API_CreateDeploymentStrategy.html
 */
const KEYS = new Set([
  "DeploymentDurationInMinutes",
  "Description",
  "FinalBakeTimeInMinutes",
  "GrowthFactor",
  "GrowthType",
  "Name",
  "ReplicateTo",
  "Tags",
]);
const REQUIRED = ["DeploymentDurationInMinutes", "GrowthFactor", "Name"];

const strategy = JSON.parse(raw) as Record<string, unknown>;
const int = (key: string) => strategy[key] as number;

describe("AppConfig deployment strategy", () => {
  it("uses only documented fields and sets the required ones", () => {
    expect(Object.keys(strategy).filter((key) => !KEYS.has(key))).toEqual([]);
    for (const key of REQUIRED) expect(strategy).toHaveProperty(key);
  });

  it("stays inside the documented ranges", () => {
    const name = strategy.Name as string;
    expect(name.length).toBeGreaterThanOrEqual(1);
    expect(name.length).toBeLessThanOrEqual(64);
    expect((strategy.Description as string).length).toBeLessThanOrEqual(1024);
    for (const key of ["DeploymentDurationInMinutes", "FinalBakeTimeInMinutes"]) {
      expect(Number.isInteger(int(key))).toBe(true);
      expect(int(key)).toBeGreaterThanOrEqual(0);
      expect(int(key)).toBeLessThanOrEqual(1440);
    }
    expect(int("GrowthFactor")).toBeGreaterThanOrEqual(1);
    expect(int("GrowthFactor")).toBeLessThanOrEqual(100);
    expect(["LINEAR", "EXPONENTIAL"]).toContain(strategy.GrowthType);
    expect(["NONE", "SSM_DOCUMENT"]).toContain(strategy.ReplicateTo);
  });

  it("rolls out in steps and keeps watching alarms after the last step", () => {
    expect(int("GrowthFactor")).toBeLessThan(100);
    expect(int("FinalBakeTimeInMinutes")).toBeGreaterThan(0);
  });
});
