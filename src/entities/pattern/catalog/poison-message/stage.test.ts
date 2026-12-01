import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  RESTART_AT_STEP,
  runScenario,
  stateAt,
  STEP_MS,
  type SimulationParams,
} from "@/entities/pattern/catalog/poison-message/simulation";
import {
  logRows,
  motionAt,
  orderKey,
  partitionCells,
  poisonFate,
} from "@/entities/pattern/catalog/poison-message/stage";

const run = (change: Partial<SimulationParams>) => runScenario({ ...DEFAULT_PARAMS, ...change });
const tones = (change: Partial<SimulationParams>, step: number) =>
  partitionCells(stateAt(run(change), step * STEP_MS).state)
    .map((cell) => (cell.dashed ? "x" : cell.tone[0]))
    .join("");

describe("poison message stage helpers", () => {
  it("colours the poison record red and the records behind it amber while the task is stuck", () => {
    expect(tones({}, 6)).toBe("oofbbb");
    expect(partitionCells(stateAt(run({}), 3 * STEP_MS).state, orderKey)[2]?.text).toBe("o-3");
  });

  it("dashes the skipped record, red only when nothing recorded it", () => {
    expect(tones({ errorsTolerance: "all" }, 5)).toBe("ooxoo");
    const lost = partitionCells(stateAt(run({ errorsTolerance: "all" }), 5 * STEP_MS).state);
    expect(lost[2]?.tone).toBe("fail");
    const parked = run({ errorsTolerance: "all", deadLetterQueue: true });
    expect(partitionCells(stateAt(parked, 5 * STEP_MS).state)[2]?.tone).toBe("block");
    expect(poisonFate(stateAt(parked, 5 * STEP_MS).state)).toBe("parked");
  });

  it("polls, then reports to the DLQ before the task fails", () => {
    const trace = run({ deadLetterQueue: true });
    const during = (step: number, t: number) => motionAt(trace, (step - 1 + t) * STEP_MS);
    expect(during(3, 0.2).flights).toMatchObject([{ hop: "poll", tone: "fail", failed: true }]);
    expect(during(3, 0.2).taskState).toBe("RUNNING");
    expect(during(3, 0.7).flights).toMatchObject([{ hop: "report", tone: "block" }]);
    expect(during(3, 0.7).taskState).toBe("RUNNING");
    expect(during(RESTART_AT_STEP, 0.2).restarting).toBe(true);
    expect(during(5, 0.5).flights).toEqual([]);
  });

  it("splits a task failure into two log rows", () => {
    const { state } = stateAt(run({}), 4 * STEP_MS);
    expect(logRows(state, 3)).toEqual([
      "task 0 FAILED at orders-0@2:",
      "  Tolerance exceeded in error handler",
    ]);
  });
});
