import { describe, expect, it } from "vitest";

import properties from "@/snippets/synchronous-io/application.properties?raw";
import { runPool } from "@/snippets/synchronous-io/threads";

/**
 * Keys this file uses with their documented defaults, from the Spring Boot "Common Application
 * Properties" appendix (Spring Boot 4.2.0):
 * https://docs.spring.io/spring-boot/appendix/application-properties/index.html
 */
const DOCUMENTED = new Map([
  ["server.tomcat.threads.max", "200"],
  ["server.tomcat.threads.min-spare", "10"],
  ["server.tomcat.max-connections", "8192"],
  ["server.tomcat.accept-count", "100"],
  ["spring.threads.virtual.enabled", "false"],
]);

const entries = new Map(
  properties
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => {
      const at = line.indexOf("=");
      return [line.slice(0, at), line.slice(at + 1)] as const;
    }),
);

describe("synchronous-io application.properties", () => {
  it("uses only documented keys, at their documented defaults", () => {
    expect([...entries.keys()].toSorted()).toEqual([...DOCUMENTED.keys()].toSorted());
    for (const [key, value] of entries) expect(value, key).toBe(DOCUMENTED.get(key));
  });

  it("keeps platform threads, so threads.max is the pool the model runs", () => {
    expect(entries.get("spring.threads.virtual.enabled")).toBe("false");
    const threadsMax = Number(entries.get("server.tomcat.threads.max"));
    expect(Number(entries.get("server.tomcat.threads.min-spare"))).toBeLessThanOrEqual(threadsMax);
    // The comment's ceiling: threads.max / 2.005 s per request.
    expect(threadsMax / 2.005).toBeCloseTo(99.75, 2);
    const options = {
      threadsMax,
      ratePerSec: 150,
      durationMs: 60_000,
      cpuMs: 5,
      ioMs: 2_000,
      clientTimeoutMs: 10_000,
      seed: 42,
    };
    expect(runPool({ ...options, mode: "blocking" }).peakBusy).toBe(threadsMax);
    expect(runPool({ ...options, mode: "async" }).timedOut).toBe(0);
  });
});
