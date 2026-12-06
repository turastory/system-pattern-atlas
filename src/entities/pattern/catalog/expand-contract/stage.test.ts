import { describe, expect, it } from "vitest";

import { PHASES, THUMBNAIL_SCENARIO } from "@/entities/pattern/catalog/expand-contract/simulation";
import { count, mb, THUMB_PHASES, timeX } from "@/entities/pattern/catalog/expand-contract/stage";

describe("expand-contract stage", () => {
  it("keeps the thumbnail's timeline equal to the recorded phases run", () => {
    const near = (a: number, b: number) => expect(Math.abs(a - b)).toBeLessThan(1);
    near(THUMB_PHASES.expandMs, PHASES.phases.find((p) => p.name === "expand")!.fromMs);
    near(THUMB_PHASES.backfill.fromMs, PHASES.phases.find((p) => p.name === "backfill")!.fromMs);
    near(THUMB_PHASES.backfill.toMs, PHASES.migrations.find((m) => m.kind === "backfill")!.atMs);
    near(THUMB_PHASES.dropMs, PHASES.migrations.find((m) => m.kind === "contract")!.atMs);
    const slotDeploys = PHASES.deploys.filter((d) => d.slot !== null);
    expect(THUMB_PHASES.deploys.map((d) => d.to)).toEqual(slotDeploys.map((d) => d.to));
    THUMB_PHASES.deploys.forEach((d, i) => near(d.atMs, slotDeploys[i]!.atMs));
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_600);
  });

  it("formats labels", () => {
    expect(count(1600)).toBe("1,600");
    expect(mb(1354160)).toBe("1.4");
    expect(timeX(1000, 3000, 2000, 0, 100)).toBe(50);
    expect(timeX(1000, 3000, 0, 0, 100)).toBe(0);
  });
});
