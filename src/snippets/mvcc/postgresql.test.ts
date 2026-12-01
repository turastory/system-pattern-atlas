import { describe, expect, it } from "vitest";

import config from "@/snippets/mvcc/postgresql.conf?raw";

/**
 * Settings from the PostgreSQL 17 docs, 19.10 Automatic Vacuuming
 * (https://www.postgresql.org/docs/17/runtime-config-autovacuum.html) and 19.8.3 What to Log
 * (https://www.postgresql.org/docs/17/runtime-config-logging.html), read 2026-12-01. The file
 * itself was loaded by postgres:17.12 in Docker (research/verify/mvcc/verify-config.sh).
 */
const DOCUMENTED: Record<string, "bool" | "time" | "int" | "real"> = {
  autovacuum: "bool",
  autovacuum_naptime: "time",
  autovacuum_vacuum_threshold: "int",
  autovacuum_vacuum_scale_factor: "real",
  log_autovacuum_min_duration: "time",
};

function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^([a-z_]+)\s*=\s*(\S+)\s*$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", (match[2] ?? "").replace(/^'(.*)'$/, "$1")]);
}

describe("mvcc postgresql.conf", () => {
  const found = Object.fromEntries(entries(config));

  it("sets only documented autovacuum settings with values of the right type", () => {
    expect(Object.keys(found).toSorted()).toEqual(Object.keys(DOCUMENTED).toSorted());
    for (const [name, value] of Object.entries(found)) {
      const type = DOCUMENTED[name];
      if (type === "bool") expect(["on", "off"], name).toContain(value);
      if (type === "time") expect(value, name).toMatch(/^\d+(ms|s|min|h|d)?$/);
      if (type === "int") expect(value, name).toMatch(/^\d+$/);
      if (type === "real") expect(Number(value), name).toBeGreaterThan(0);
    }
  });

  it("vacuums a large table sooner than the defaults (50 + 0.2 * reltuples)", () => {
    const threshold = (rows: number) =>
      Number(found.autovacuum_vacuum_threshold) +
      Number(found.autovacuum_vacuum_scale_factor) * rows;
    expect(threshold(100_000_000)).toBeLessThan(50 + 0.2 * 100_000_000);
  });
});
