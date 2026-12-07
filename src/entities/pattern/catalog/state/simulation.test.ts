import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/state/recordedRuns";
import {
  exploreFlags,
  exploreTable,
  nextStatus,
  outcomeOf,
  replayFlags,
  replayMachine,
  replayTable,
  type SceneId,
} from "@/entities/pattern/catalog/state/simulation";

describe("state scenes", () => {
  it("ports the lab's flag order: it breaks as many sequences as the recorded Go test", () => {
    expect(exploreFlags(6)).toEqual({
      sequences: RECORDED.property.flagsBefore.sequences,
      violations: RECORDED.property.flagsBefore.violations,
    });
  });

  it("ports the lab's transition table: it breaks no sequence, as recorded", () => {
    expect(exploreTable(6)).toEqual({
      sequences: RECORDED.property.tableBefore.sequences,
      violations: RECORDED.property.tableBefore.violations,
    });
    expect(replayTable(["pay", "cancel", "ship"]).map((step) => step.accepted)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("ships a cancelled order with flags and rejects it with the state machine", () => {
    const flags = replayFlags(["pay", "cancel", "ship"]);
    expect(flags.steps.map((step) => step.accepted)).toEqual([true, true, true]);
    expect(flags.steps[2]?.broke).toBe("ship after cancel");
    expect(flags.flags).toEqual({
      isPaid: true,
      isShipped: true,
      isDelivered: false,
      isCancelled: true,
    });
    expect(replayMachine(["pay", "cancel", "ship"]).map((step) => step.accepted)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it("reads each status's transitions from the page's example", () => {
    expect(nextStatus("created", "pay")).toBe("paid");
    expect(nextStatus("paid", "pack")).toBe("packed");
    expect(nextStatus("packed", "cancel")).toBeUndefined();
    expect(nextStatus("cancelled", "ship")).toBeUndefined();
  });

  it("ends every scene as its chapter says", () => {
    const scenes: SceneId[] = ["flags", "property", "table", "addState", "objects"];
    for (const scene of scenes) expect(outcomeOf(scene), scene).toBe("expected");
  });
});
