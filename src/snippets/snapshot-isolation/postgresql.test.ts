import { describe, expect, it } from "vitest";

import config from "@/snippets/snapshot-isolation/postgresql.conf?raw";

/**
 * Settings from the PostgreSQL 17 docs, 19.11.1 Statement Behavior
 * (https://www.postgresql.org/docs/17/runtime-config-client.html, read 2026-12-01): both take
 * a time value; transaction_timeout was added in PostgreSQL 17. The file itself was loaded by
 * postgres:17.12 in Docker (research/verify/snapshot-isolation/verify-config.sh).
 */
const TIME_SETTINGS = new Set(["idle_in_transaction_session_timeout", "transaction_timeout"]);
const UNITS = ["us", "ms", "s", "min", "h", "d"];

function entries(text: string): [string, string][] {
  return text
    .split("\n")
    .map((line) => /^([a-z_]+)\s*=\s*'([^']*)'\s*$/.exec(line.trim()))
    .filter((match) => match !== null)
    .map((match) => [match[1] ?? "", match[2] ?? ""]);
}

/** A PostgreSQL time value in milliseconds (no unit means milliseconds for these settings). */
function toMs(value: string): number {
  const match = /^(\d+)\s*([a-z]*)$/.exec(value);
  if (!match) throw new Error(`not a time value: ${value}`);
  const unit = match[2] || "ms";
  if (!UNITS.includes(unit)) throw new Error(`unknown unit: ${unit}`);
  const scale: Record<string, number> = {
    us: 0.001,
    ms: 1,
    s: 1000,
    min: 60_000,
    h: 3_600_000,
    d: 86_400_000,
  };
  return Number(match[1]) * (scale[unit] ?? 1);
}

describe("snapshot isolation postgresql.conf", () => {
  it("sets only documented time settings with valid values", () => {
    const found = entries(config);
    expect(found.map(([name]) => name).toSorted()).toEqual([...TIME_SETTINGS].toSorted());
    for (const [, value] of found) expect(toMs(value)).toBeGreaterThan(0);
  });

  it("ends idle transactions sooner than long ones", () => {
    const values = Object.fromEntries(entries(config));
    // If transaction_timeout <= idle_in_transaction_session_timeout, PostgreSQL ignores the
    // longer one (same docs page).
    expect(toMs(values.transaction_timeout ?? "")).toBeGreaterThan(
      toMs(values.idle_in_transaction_session_timeout ?? ""),
    );
  });
});
