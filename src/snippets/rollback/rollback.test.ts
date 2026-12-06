import { describe, expect, it } from "vitest";

import {
  chooseUndo,
  previous,
  remember,
  type Situation,
  unreadable,
} from "@/snippets/rollback/rollback";

const v1Reads = ["pending", "paid", "shipped"];
const base: Situation = {
  behindFlag: false,
  previousRunning: false,
  previousArtifactKept: true,
  writtenByCurrent: ["paid"],
  readByPrevious: v1Reads,
  forwardOnlyMigration: false,
};

describe("choosing how to undo a release", () => {
  it("prefers a flag, then a traffic switch, then a redeploy", () => {
    expect(chooseUndo({ ...base, behindFlag: true, previousRunning: true }).undo).toBe("flag-off");
    expect(chooseUndo({ ...base, previousRunning: true }).undo).toBe("switch-traffic");
    expect(chooseUndo(base).undo).toBe("redeploy-previous");
  });

  it("rolls forward when the previous version cannot read the data or the schema", () => {
    const wrote = { ...base, previousRunning: true, writtenByCurrent: ["paid", "on_hold"] };
    expect(unreadable(wrote)).toEqual(["on_hold"]);
    expect(chooseUndo(wrote)).toEqual({
      undo: "roll-forward",
      reason: "the previous version cannot read on_hold",
    });
    expect(chooseUndo({ ...wrote, readByPrevious: [...v1Reads, "on_hold"] }).undo).toBe(
      "switch-traffic",
    );
    expect(chooseUndo({ ...base, forwardOnlyMigration: true }).undo).toBe("roll-forward");
  });

  it("rolls forward when the previous artifact is gone", () => {
    expect(chooseUndo({ ...base, previousArtifactKept: false }).undo).toBe("roll-forward");
  });
});

describe("release history", () => {
  it("keeps the last revisions and forgets older ones", () => {
    let history: string[] = [];
    for (const r of ["v1", "v2", "v3"]) history = remember(history, r, 1);
    expect(history).toEqual(["v2", "v3"]);
    expect(previous(history)).toBe("v2");
    expect(previous(remember([], "v1", 0))).toBeUndefined();
    expect(remember(["v1"], "v2", 0)).toEqual(["v2"]);
  });
});
