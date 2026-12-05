import { describe, expect, it } from "vitest";

import {
  RegionHealth,
  runRecovery,
  STANDING,
  STEPS,
  type Step,
} from "@/snippets/disaster-recovery-strategies/recoveryRunbook";

function fakeDeps(durations: Partial<Record<Step, number>>) {
  let clock = 0;
  const ran: Step[] = [];
  const action = (step: Step) => async () => {
    ran.push(step);
    clock += durations[step] ?? 0;
  };
  return {
    ran,
    deps: {
      actions: {
        "restore-data": action("restore-data"),
        "promote-data": action("promote-data"),
        "start-app": action("start-app"),
        route: action("route"),
      },
      now: () => clock,
    },
  };
}

describe("runRecovery", () => {
  it("restores, starts and routes for backup and restore", async () => {
    const { ran, deps } = fakeDeps({ "restore-data": 3_000, "start-app": 500, route: 10 });
    const timings = await runRecovery("backup-restore", deps);
    expect(ran).toEqual(["restore-data", "start-app", "route"]);
    expect(timings.at(-1)?.endedAt).toBe(3_510);
  });

  it("only promotes and routes for warm standby", async () => {
    const { ran, deps } = fakeDeps({ "promote-data": 100 });
    await runRecovery("warm-standby", deps);
    expect(ran).toEqual(["promote-data", "route"]);
  });

  it("routes away from the lost Region before promoting in active/active", async () => {
    const { ran, deps } = fakeDeps({});
    await runRecovery("active-active", deps);
    expect(ran).toEqual(["route", "promote-data"]);
  });

  it("starts the application only where it is not already running", () => {
    for (const [strategy, standing] of Object.entries(STANDING))
      expect(STEPS[strategy as keyof typeof STEPS].includes("start-app")).toBe(
        !standing.appRunning,
      );
  });
});

describe("RegionHealth", () => {
  it("declares the Region lost after the threshold of misses in a row and stays lost", () => {
    const health = new RegionHealth(3);
    expect([false, false, true, false, false, false, true].map((ok) => health.record(ok))).toEqual([
      "suspect",
      "suspect",
      "healthy",
      "suspect",
      "suspect",
      "lost",
      "lost",
    ]);
  });
});
