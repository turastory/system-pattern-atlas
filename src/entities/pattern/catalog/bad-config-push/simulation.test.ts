import { describe, expect, it } from "vitest";

import {
  FLEET,
  GLOBAL,
  haltAt,
  maxFailed,
  schedule,
  STAGED,
  stateAt,
  THUMBNAIL_SCENARIO,
  TIMING,
  type SimulationParams,
} from "@/entities/pattern/catalog/bad-config-push/simulation";

const END = 6000;

describe("bad config push model", () => {
  it("schedules every server once, wave by wave, a bake time apart", () => {
    const plan = schedule(STAGED);
    expect(plan).toHaveLength(FLEET);
    expect(plan.map((node) => node.wave)).toEqual([0, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2]);
    expect(plan[1]?.applyAt).toBe(TIMING.pushAtMs + STAGED.bakeMs);
  });

  it("changes nothing before the push", () => {
    const state = stateAt(GLOBAL, TIMING.pushAtMs - 1);
    expect(state.phase.kind).toBe("idle");
    expect(state.nodes.every((node) => node.status === "old")).toBe(true);
  });

  it("puts a good config on every server within half a second in one wave", () => {
    const good: SimulationParams = { ...GLOBAL, change: "good" };
    const state = stateAt(good, TIMING.pushAtMs + 500);
    expect(state.updated).toBe(FLEET);
    expect(state.phase.kind).toBe("done");
    expect(maxFailed(good, END)).toBe(0);
  });

  it("fails every server when a bad config goes out in one wave", () => {
    expect(stateAt(GLOBAL, TIMING.pushAtMs + 500).failed).toBe(FLEET);
    expect(stateAt(GLOBAL, END).failed).toBe(FLEET);
    expect(haltAt(GLOBAL)).toBeNull();
  });

  it("fails every server on an invalid config unless servers validate it", () => {
    const invalid: SimulationParams = { ...GLOBAL, change: "invalid" };
    expect(stateAt(invalid, END).failed).toBe(FLEET);
    const validated = stateAt({ ...invalid, validate: true }, END);
    expect(validated.rejected).toBe(FLEET);
    expect(validated.failed).toBe(0);
  });

  it("does not save a config that passes the schema but breaks at run time", () => {
    expect(stateAt({ ...GLOBAL, validate: true }, END).failed).toBe(FLEET);
  });

  it("reaches every server in waves when nothing stops the push", () => {
    const waves: SimulationParams = { ...STAGED, autoHalt: false };
    expect(stateAt(waves, TIMING.pushAtMs + STAGED.bakeMs - 1).failed).toBe(1);
    expect(stateAt(waves, END).failed).toBe(FLEET);
  });

  it("stops after the first wave and rolls it back with a health check", () => {
    expect(haltAt(STAGED)).toBe(TIMING.pushAtMs + TIMING.detectMs);
    expect(maxFailed(STAGED, END)).toBe(1);
    const halted = stateAt(STAGED, TIMING.pushAtMs + TIMING.detectMs + 1);
    expect(halted.phase.kind).toBe("halted");
    const end = stateAt(STAGED, END);
    expect(end.phase.kind).toBe("rolledBack");
    expect(end.failed).toBe(0);
    expect(end.nodes.filter((node) => node.status === "rolledBack")).toHaveLength(1);
    expect(end.nodes.filter((node) => node.status === "old")).toHaveLength(FLEET - 1);
  });

  it("loops the thumbnail: the global fleet all failed, the staged fleet back to normal", () => {
    const [global, staged] = THUMBNAIL_SCENARIO.fleets;
    expect(stateAt(global, THUMBNAIL_SCENARIO.stillAtMs).failed).toBe(FLEET);
    expect(stateAt(staged, THUMBNAIL_SCENARIO.stillAtMs).failed).toBe(0);
    expect(maxFailed(staged, THUMBNAIL_SCENARIO.periodMs)).toBe(1);
  });
});
