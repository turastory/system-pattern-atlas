import { describe, expect, it } from "vitest";

import {
  ALIAS,
  HOST_CORES,
  IN_FLIGHT,
  IN_PLACE,
  LONG_WORK_MS,
  NGINX_VERSION,
  PG_VERSION,
  ROLLBACK,
  SCHEMA,
  SWITCH,
  SWITCH_KEEPALIVE,
  VM_CPUS,
} from "@/entities/pattern/catalog/blue-green/simulation";

describe("blue-green recorded runs", () => {
  it("recorded the machine and versions", () => {
    expect(HOST_CORES).toBe(14);
    expect(VM_CPUS).toBe(4);
    expect(NGINX_VERSION).toMatch(/^1\.\d+\.\d+$/);
    expect(PG_VERSION).toMatch(/^17\./);
  });

  it("failed requests in place and none when switching between two environments", () => {
    expect(IN_PLACE.errors).toBeGreaterThan(0);
    expect(IN_PLACE.lastErrorMs).toBeGreaterThan(IN_PLACE.firstErrorMs);
    for (const run of [SWITCH, SWITCH_KEEPALIVE]) {
      expect(run.errors).toBe(0);
      expect(run.requests).toBe(2_000);
      // Blue answered only requests sent within a moment of the reload, then green took over.
      expect(run.lastBlueMs - run.switchMs).toBeLessThan(250);
      expect(run.green.slice(0, 15).every((n) => n === 0)).toBe(true);
      expect(run.blue.slice(-20).every((n) => n === 0)).toBe(true);
    }
  });

  it("lost in-flight requests when blue exited and kept them when it drained", () => {
    const [kill, drain] = IN_FLIGHT;
    expect(kill).toMatchObject({ ok: 0, failed: 20 });
    expect(kill.codes.every((code) => code === 502)).toBe(true);
    expect(Math.max(...kill.latencyMs)).toBeLessThan(LONG_WORK_MS / 2);
    expect(drain).toMatchObject({ ok: 20, failed: 0 });
    expect(Math.min(...drain.latencyMs)).toBeGreaterThanOrEqual(LONG_WORK_MS);
  });

  it("kept keep-alive clients on blue after a DNS-style switch until blue drained", () => {
    const [fresh, kept] = ALIAS;
    expect(fresh.blueAfterSwitch).toBe(0);
    expect(kept.blueShareMid).toBeGreaterThan(0.5);
    expect(kept.lastBlueMs).toBeLessThan(8_100);
    expect(fresh.errors + kept.errors).toBe(0);
  });

  it("rolled back with the same reload and no failures", () => {
    expect(ROLLBACK.errors).toBe(0);
    expect(ROLLBACK.firstBlueAfterBackMs).toBeLessThan(100);
  });

  it("broke blue with a rename and not with an additive migration", () => {
    const [rename, expand] = SCHEMA;
    expect(rename.beforeMigration.err).toBe(0);
    expect(
      rename.blueAfterMigration.err /
        (rename.blueAfterMigration.ok + rename.blueAfterMigration.err),
    ).toBeGreaterThan(0.95);
    expect(rename.backOnBlue.err).toBeGreaterThan(rename.backOnBlue.ok * 10);
    for (const phase of [
      expand.beforeMigration,
      expand.blueAfterMigration,
      expand.green,
      expand.backOnBlue,
    ])
      expect(phase.err).toBe(0);
  });
});
