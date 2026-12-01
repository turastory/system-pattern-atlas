import { describe, expect, it } from "vitest";

import config from "@/snippets/connection-pool-exhaustion/hikari.properties?raw";
import { PROTECTED_PARAMS } from "@/entities/pattern/catalog/connection-pool-exhaustion/simulation";

/*
 * HikariCP itself loads this file in research/verify/connection-pool-exhaustion/run.sh
 * (new HikariConfig(path), HikariCP 7.1.0): it rejects unknown property names, and the pool it
 * starts reports statement_timeout = 2s from PostgreSQL. This test keeps the file in line with
 * the simulation. Property names: https://github.com/brettwooldridge/HikariCP#gear-configuration-knobs-baby
 * (read 2026-12-01).
 */

function parseProperties(text: string): Record<string, string> {
  const entries = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index), line.slice(index + 1)] as const;
    });
  return Object.fromEntries(entries);
}

/** HikariConfig properties used here, as the README lists them. */
const HIKARI_PROPERTIES = new Set([
  "poolName",
  "jdbcUrl",
  "username",
  "password",
  "maximumPoolSize",
  "minimumIdle",
  "connectionTimeout",
  "idleTimeout",
  "keepaliveTime",
  "maxLifetime",
  "leakDetectionThreshold",
  "connectionInitSql",
  "validationTimeout",
]);

const properties = parseProperties(config);

describe("connection pool exhaustion hikari.properties", () => {
  it("uses only HikariCP property names, or dataSource.* for the JDBC driver", () => {
    for (const key of Object.keys(properties))
      expect(HIKARI_PROPERTIES.has(key) || key.startsWith("dataSource.")).toBe(true);
  });

  it("matches the simulation's protected settings", () => {
    expect(Number(properties.maximumPoolSize)).toBe(PROTECTED_PARAMS.maximumPoolSize);
    expect(Number(properties.connectionTimeout)).toBe(PROTECTED_PARAMS.connectionTimeout);
    expect(Number(properties.leakDetectionThreshold)).toBe(PROTECTED_PARAMS.leakDetectionThreshold);
    expect(properties["dataSource.options"]).toBe(
      `-c statement_timeout=${PROTECTED_PARAMS.statementTimeout}`,
    );
  });

  it("keeps HikariCP's lower bounds", () => {
    // connectionTimeout at least 250 ms; leakDetectionThreshold 0 or at least 2000 ms.
    expect(Number(properties.connectionTimeout)).toBeGreaterThanOrEqual(250);
    expect(Number(properties.leakDetectionThreshold)).toBeGreaterThanOrEqual(2000);
  });
});
