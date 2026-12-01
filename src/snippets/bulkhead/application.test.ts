import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import config from "@/snippets/bulkhead/application.yml?raw";
import { THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/bulkhead/simulation";

/**
 * Setter names of Resilience4j's CommonBulkheadConfigurationProperties.InstanceProperties and
 * CommonThreadPoolBulkheadConfigurationProperties.InstanceProperties, which Spring Boot binds
 * `resilience4j.bulkhead.instances.<name>.*` and `resilience4j.thread-pool-bulkhead.instances.<name>.*`
 * to (prefixes from resilience4j-spring-boot3 BulkheadProperties and ThreadPoolBulkheadProperties).
 * Source (aa9aacb8): https://github.com/resilience4j/resilience4j/tree/aa9aacb8cb5333f2dee2590ff07f05f2c942d602/resilience4j-framework-common/src/main/java/io/github/resilience4j/common/bulkhead/configuration
 * (read 2026-12-01).
 */
const BULKHEAD_INSTANCE_KEYS: ReadonlySet<string> = new Set([
  "baseConfig",
  "eventConsumerBufferSize",
  "maxConcurrentCalls",
  "maxWaitDuration",
  "writableStackTraceEnabled",
]);

const THREAD_POOL_BULKHEAD_INSTANCE_KEYS: ReadonlySet<string> = new Set([
  "baseConfig",
  "contextPropagators",
  "coreThreadPoolSize",
  "eventConsumerBufferSize",
  "keepAliveDuration",
  "maxThreadPoolSize",
  "queueCapacity",
  "writableStackTraceEnabled",
]);

type Instances = Record<string, Record<string, unknown>>;

const root = parse(config).resilience4j;
const bulkheads = root.bulkhead.instances as Instances;
const threadPools = root["thread-pool-bulkhead"].instances as Instances;

/** Spring Boot duration like "0ms" or "20ms", in ms. */
function ms(value: unknown): number {
  const match = /^(\d+)ms$/.exec(String(value));
  if (!match) throw new Error(`not a ms duration: ${String(value)}`);
  return Number(match[1]);
}

describe("bulkhead application.yml", () => {
  it("uses only property names Resilience4j binds", () => {
    for (const [name, properties] of Object.entries(bulkheads)) {
      for (const key of Object.keys(properties)) {
        expect(BULKHEAD_INSTANCE_KEYS.has(key), `bulkhead.${name}.${key}`).toBe(true);
      }
    }
    for (const [name, properties] of Object.entries(threadPools)) {
      for (const key of Object.keys(properties)) {
        expect(THREAD_POOL_BULKHEAD_INSTANCE_KEYS.has(key), `thread-pool.${name}.${key}`).toBe(
          true,
        );
      }
    }
  });

  it("matches the per-dependency pools the simulation runs", () => {
    for (const dependency of ["inventory", "pricing"] as const) {
      expect({
        maxConcurrentCalls: bulkheads[dependency]?.maxConcurrentCalls,
        maxWaitDurationMs: ms(bulkheads[dependency]?.maxWaitDuration),
      }).toEqual(THUMBNAIL_SCENARIO.base.perDependency[dependency]);
    }
  });

  it("keeps the thread pool's core size at or below its max size, as ThreadPoolBulkheadConfig requires", () => {
    const pool = threadPools.reportExport!;
    expect(Number(pool.coreThreadPoolSize)).toBeLessThanOrEqual(Number(pool.maxThreadPoolSize));
    expect(ms(pool.keepAliveDuration)).toBe(20);
  });
});
