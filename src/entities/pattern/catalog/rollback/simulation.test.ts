import { describe, expect, it } from "vitest";

import {
  DATA,
  FLAG,
  GONE,
  HOST_CORES,
  MIGRATION,
  PG_VERSION,
  REBUILD,
  SQL_CHECK,
  SWITCH,
  UNDO,
  VM_CPUS,
} from "@/entities/pattern/catalog/rollback/simulation";

describe("rollback recorded runs", () => {
  it("recorded the machine and versions", () => {
    expect(HOST_CORES).toBe(14);
    expect(VM_CPUS).toBe(4);
    expect(PG_VERSION).toMatch(/^17\./);
  });

  it("failed about 30% of requests on v2 before every rollback", () => {
    for (const run of [UNDO, GONE, SWITCH, FLAG]) {
      expect(Math.abs(run.errorRateBefore - 0.3), run.run).toBeLessThan(0.02);
      expect(run.errorsInLastSecond, run.run).toBe(0);
    }
  });

  it("stopped the failures soonest by switching traffic, then the flag, then undo", () => {
    expect(SWITCH.recoveredAfterMs!).toBeLessThan(FLAG.recoveredAfterMs!);
    expect(FLAG.recoveredAfterMs!).toBeLessThan(UNDO.recoveredAfterMs!);
    expect(UNDO.recoveredAfterMs!).toBeLessThan(GONE.recoveredAfterMs!);
  });

  it("waited for the rebuilt image and the image pull back-off", () => {
    expect(REBUILD.v1States).toEqual(
      expect.arrayContaining(["waiting/ErrImagePull", "waiting/ImagePullBackOff"]),
    );
    expect(REBUILD.firstV1ReadyMs).toBeGreaterThan(REBUILD.importDoneMs);
    expect(REBUILD.importDoneMs).toBeGreaterThan(REBUILD.startMs);
    // The artifact scene shows the first 45 s of this run.
    expect(GONE.decisionMs + GONE.recoveredAfterMs!).toBeLessThan(45_000);
  });

  it("failed on_hold reads after going back to v1 but not to v1.5", () => {
    const [v1, prepare] = DATA;
    expect(v1.reads.back.err).toBeGreaterThan(prepare.reads.back.err * 3);
    // v1.5's few failures all fall in the half second after the switch back.
    const backBucket = Math.floor(prepare.stepsMs[1]! / 500);
    expect(prepare.readFailed.slice(backBucket + 1).every((n) => n === 0)).toBe(true);
  });

  it("could not undo the migration with its down section", () => {
    expect(MIGRATION.phases.back.err).toBeGreaterThan(MIGRATION.phases.back.ok * 10);
    expect(MIGRATION.phases.after_down.ok).toBe(0);
    expect(MIGRATION.failed.slice(-5).every((n) => n === 0)).toBe(true);
    expect(SQL_CHECK.up).toMatch(/^exit=0/);
    expect(SQL_CHECK.downClean).toMatch(/^exit=0/);
    expect(SQL_CHECK.nullAfterDown).toBe("200/200");
    expect(SQL_CHECK.downAfterOnHold).toContain("is violated by some row");
    expect(SQL_CHECK.columnsAfterFailedDown).not.toContain("legacy_total");
  });
});
