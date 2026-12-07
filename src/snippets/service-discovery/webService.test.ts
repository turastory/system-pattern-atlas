import { describe, expect, it } from "vitest";

import definition from "@/snippets/service-discovery/web-service.json";

/*
 * Checks web-service.json against the Consul service and health check references (read
 * 2026-12-07): https://developer.hashicorp.com/consul/docs/reference/service/health-check for
 * the check fields. The file was also validated with `consul validate` from Consul 1.22.7 in
 * Docker, which rejects unknown keys: research/verify/service-discovery/snippet-check.txt.
 */
const SERVICE_KEYS = new Set(["name", "id", "address", "port", "tags", "meta", "check", "checks"]);
const CHECK_KEYS = new Set([
  "id",
  "name",
  "http",
  "method",
  "header",
  "interval",
  "timeout",
  "success_before_passing",
  "failures_before_warning",
  "failures_before_critical",
  "deregister_critical_service_after",
]);
const seconds = (value: string) =>
  value.endsWith("ms")
    ? Number(value.slice(0, -2)) / 1000
    : value.endsWith("m")
      ? Number(value.slice(0, -1)) * 60
      : Number(value.slice(0, -1));

describe("web-service.json", () => {
  const { service } = definition;

  it("uses only documented service and check fields", () => {
    for (const key of Object.keys(service)) expect(SERVICE_KEYS.has(key), key).toBe(true);
    for (const key of Object.keys(service.check)) expect(CHECK_KEYS.has(key), key).toBe(true);
  });

  it("checks more often than the check may take, and deregisters a dead instance later", () => {
    const { interval, timeout, deregister_critical_service_after: deregister } = service.check;
    expect(seconds(timeout)).toBeLessThan(seconds(interval));
    expect(seconds(deregister)).toBeGreaterThan(seconds(interval) * 10);
    expect(service.check.http).toContain(`${service.address}:${service.port}`);
  });
});
