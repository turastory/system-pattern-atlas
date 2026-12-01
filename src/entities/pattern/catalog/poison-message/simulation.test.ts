import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  POISON_OFFSET,
  RESTART_AT_STEP,
  runScenario,
  stateAt,
  STEP_MS,
  STEPS,
  THUMBNAIL_SCENARIO,
  type SimulationParams,
} from "@/entities/pattern/catalog/poison-message/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/poison-message/verifiedRuns";
import {
  convertBatch,
  DEFAULT_SINK_ERRORS,
  jsonConvert,
  type SinkRecord,
} from "@/snippets/poison-message/sinkErrors";

const run = (change: Partial<SimulationParams>) => runScenario({ ...DEFAULT_PARAMS, ...change });
const RESULTS = resolve(process.cwd(), "../research/verify/poison-message/results.tsv");

function results(): Map<string, string> {
  const rows = readFileSync(RESULTS, "utf8").trim().split("\n").slice(1);
  return new Map(
    rows.map((line) => {
      const [variant, metric, value = ""] = line.split("\t");
      return [`${variant} ${metric}`, value] as const;
    }),
  );
}

describe("verifiedRuns.ts", () => {
  const recorded = results();
  const get = (key: string) => recorded.get(key);

  it("matches results.tsv for errors.tolerance=none", () => {
    const none = VERIFIED.variants.none;
    expect(get("none task_state_first")).toBe(none.taskStateFirst);
    expect(Number(get("none sink_lines_first"))).toBe(none.sinkLinesFirst);
    expect(get("none trace")).toBe(none.trace);
    expect(get("none task_state_after_restart")).toBe(none.taskStateAfterRestart);
    expect(Number(get("none sink_lines_after_restart"))).toBe(none.sinkLinesAfterRestart);
    expect(Number(get("none task_failures_logged"))).toBe(none.taskFailuresLogged);
  });

  it("matches results.tsv for errors.tolerance=none with a dead-letter topic", () => {
    const noneDlq = VERIFIED.variants.noneDlq;
    expect(get("none-dlq task_state")).toBe(noneDlq.taskState);
    expect(Number(get("none-dlq dlq_records"))).toBe(noneDlq.dlqRecords);
    expect(Number(get("none-dlq error_log_lines"))).toBe(noneDlq.errorLogLines);
    expect(get("none-dlq task_state_after_restart")).toBe(noneDlq.taskStateAfterRestart);
    expect(Number(get("none-dlq dlq_records_after_restart"))).toBe(noneDlq.dlqRecordsAfterRestart);
  });

  it("matches results.tsv for errors.tolerance=all", () => {
    expect(get("all-log task_state")).toBe(VERIFIED.variants.allLog.taskState);
    expect(get("all-log sink_orders")).toBe(VERIFIED.variants.allLog.sinkOrders.join(","));
    expect(Number(get("all-log error_log_lines"))).toBe(VERIFIED.variants.allLog.errorLogLines);
    expect(get("all-dlq task_state")).toBe(VERIFIED.variants.allDlq.taskState);
    expect(Number(get("all-dlq sink_lines"))).toBe(VERIFIED.variants.allDlq.sinkLines);
    expect(Number(get("all-dlq dlq_records"))).toBe(VERIFIED.variants.allDlq.dlqRecords);
    for (const [header, value] of Object.entries(VERIFIED.variants.allDlq.headers)) {
      expect(get(`all-dlq header:${header}`)).toBe(value);
    }
  });

  it("is reproduced by convertBatch on the run's one batch", () => {
    const batch: SinkRecord[] = VERIFIED.records.map((key, offset) => ({
      topic: "orders",
      partition: 0,
      offset,
      key,
      value:
        offset === VERIFIED.poisonOffset
          ? `{"order":"o-3","amount":`
          : `{"order":"${key}","amount":100}`,
    }));
    expect(() => convertBatch(batch, DEFAULT_SINK_ERRORS, jsonConvert)).toThrow(
      VERIFIED.variants.none.trace,
    );
    const skipped = convertBatch(
      batch,
      { ...DEFAULT_SINK_ERRORS, errorsTolerance: "all", logEnable: true },
      jsonConvert,
    );
    expect(skipped.converted.map(({ record }) => record.key)).toEqual(
      VERIFIED.variants.allLog.sinkOrders,
    );
    expect(skipped.logLines).toHaveLength(VERIFIED.variants.allLog.errorLogLines);
    const parked = convertBatch(
      batch,
      { errorsTolerance: "all", deadLetterTopic: "orders-dlq", logEnable: true },
      jsonConvert,
    );
    expect(parked.deadLettered.map((record) => record.headers)).toEqual([
      VERIFIED.variants.allDlq.headers,
    ]);
  });
});

describe("poison message simulation", () => {
  it("fails the task at the poison record with the default errors.tolerance=none", () => {
    const trace = run({ restart: false });
    const failed = trace.steps.find((step) => step.kinds.includes("failed"));
    expect(failed?.step).toBe(POISON_OFFSET + 1);
    expect(failed?.state).toMatchObject({
      taskState: "FAILED",
      position: POISON_OFFSET,
      written: ["o-1", "o-2"],
    });
    expect(trace.outcome).toBe("stuck");
    // Lag grows by one with every record the producer appends.
    expect(trace.steps.map((step) => step.state.lag)).toEqual([
      0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14,
    ]);
  });

  it("fails again after a restart, at the same offset, with the backlog unwritten", () => {
    const trace = run({});
    const restart = trace.steps.find((step) => step.kinds.includes("restart"))!;
    expect(restart.step).toBe(RESTART_AT_STEP);
    expect(restart.kinds).toContain("failed");
    expect(restart.state).toMatchObject({
      taskState: "FAILED",
      position: POISON_OFFSET,
      written: ["o-1", "o-2"],
    });
    expect(trace.final.counters).toMatchObject({ failures: 2, restarts: 1 });
    expect(trace.final.lag).toBe(STEPS - POISON_OFFSET);
  });

  it("skips the poison record with errors.tolerance=all and leaves no trace by default", () => {
    const trace = run({ errorsTolerance: "all" });
    expect(trace.outcome).toBe("skipped");
    expect(trace.final.lag).toBe(0);
    expect(trace.final.written).toHaveLength(STEPS - 1);
    expect(trace.final.written).not.toContain("o-3");
    expect(trace.final.counters).toMatchObject({ skipped: 1, lostSilently: 1 });
    expect(trace.final.errorLog).toEqual([]);
  });

  it("logs the skip with errors.log.enable", () => {
    const trace = run({ errorsTolerance: "all", errorsLogEnable: true });
    expect(trace.final.errorLog).toEqual(["VALUE_CONVERTER failed at orders-0@2"]);
    expect(trace.final.counters.lostSilently).toBe(0);
  });

  it("parks the poison record in the dead-letter topic with its context", () => {
    const trace = run({ errorsTolerance: "all", deadLetterQueue: true });
    expect(trace.outcome).toBe("parked");
    expect(trace.final.deadLetter).toHaveLength(1);
    expect(trace.final.deadLetter[0]?.headers["__connect.errors.offset"]).toBe("2");
    expect(trace.final.counters.lostSilently).toBe(0);
  });

  it("copies the record to the dead-letter topic before failing, once per restart, with errors.tolerance=none", () => {
    // Kafka Connect 4.1.1 did the same: one copy, then FAILED; a second copy after the restart.
    const trace = run({ deadLetterQueue: true });
    expect(trace.outcome).toBe("stuck");
    expect(trace.final.deadLetter.map((record) => record.key)).toEqual(["o-3", "o-3"]);
    expect(VERIFIED.variants.noneDlq).toMatchObject({ dlqRecords: 1, dlqRecordsAfterRestart: 2 });
  });

  it("exposes per-step state for the stage", () => {
    const trace = run({});
    const { state } = stateAt(trace, 5 * STEP_MS);
    expect(state.log.map((entry) => entry.poison)).toEqual([false, false, true, false, false]);
    expect(state).toMatchObject({ step: 5, taskState: "FAILED", lag: 3 });
    expect(stateAt(trace, 0).index).toBe(-1);
  });

  it("is deterministic", () => {
    expect(run({})).toEqual(run({}));
  });

  it("pins the thumbnail scenario", () => {
    const [stuck, parked] = THUMBNAIL_SCENARIO.lanes.map(runScenario);
    const left = stateAt(stuck!, THUMBNAIL_SCENARIO.stillAtMs).state;
    const right = stateAt(parked!, THUMBNAIL_SCENARIO.stillAtMs).state;
    expect(left).toMatchObject({ taskState: "FAILED", lag: 8 });
    expect(left.counters.failures).toBe(2);
    expect(right).toMatchObject({ taskState: "RUNNING", lag: 0 });
    expect(right.deadLetter.map((record) => record.key)).toEqual(["o-3"]);
  });
});
