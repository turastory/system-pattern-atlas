import { describe, expect, it } from "vitest";

import {
  convertBatch,
  DEFAULT_SINK_ERRORS,
  jsonConvert,
  ToleranceExceededError,
  type SinkRecord,
} from "@/snippets/poison-message/sinkErrors";

// The six records research/verify/poison-message/run.sh produced; o-3 is truncated JSON.
const records: SinkRecord[] = ["o-1", "o-2", "o-3", "o-4", "o-5", "o-6"].map((key, offset) => ({
  topic: "orders",
  partition: 0,
  offset,
  key,
  value: key === "o-3" ? `{"order":"o-3","amount":` : `{"order":"${key}","amount":100}`,
}));

describe("convertBatch", () => {
  it("fails the whole batch on the first bad record with errors.tolerance=none", () => {
    // The run's task wrote none of the six records, o-1 and o-2 included.
    let thrown: unknown;
    try {
      convertBatch(records, DEFAULT_SINK_ERRORS, jsonConvert);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ToleranceExceededError);
    expect((thrown as ToleranceExceededError).record.offset).toBe(2);
    expect((thrown as Error).message).toBe("Tolerance exceeded in error handler");
  });

  it("fails again on the same offset when the batch is read again", () => {
    expect(() => convertBatch(records.slice(2), DEFAULT_SINK_ERRORS, jsonConvert)).toThrow(
      ToleranceExceededError,
    );
  });

  it("reports the bad record before failing with errors.tolerance=none", () => {
    // Kafka Connect 4.1.1 wrote it to the dead-letter topic and the log, then failed the task.
    let thrown: unknown;
    try {
      convertBatch(
        records,
        { errorsTolerance: "none", deadLetterTopic: "orders-dlq", logEnable: true },
        jsonConvert,
      );
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ToleranceExceededError);
    const { reported } = thrown as ToleranceExceededError;
    expect(reported.deadLettered.map((record) => record.key)).toEqual(["o-3"]);
    expect(reported.logLines).toEqual(["VALUE_CONVERTER failed at orders-0@2"]);
  });

  it("skips the bad record with errors.tolerance=all, leaving a log line only if asked", () => {
    const quiet = convertBatch(
      records,
      { ...DEFAULT_SINK_ERRORS, errorsTolerance: "all" },
      jsonConvert,
    );
    expect(quiet.converted.map(({ record }) => record.key)).toEqual([
      "o-1",
      "o-2",
      "o-4",
      "o-5",
      "o-6",
    ]);
    expect(quiet.skipped.map((record) => record.offset)).toEqual([2]);
    expect(quiet.logLines).toEqual([]);
    expect(quiet.deadLettered).toEqual([]);

    const logged = convertBatch(
      records,
      { ...DEFAULT_SINK_ERRORS, errorsTolerance: "all", logEnable: true },
      jsonConvert,
    );
    expect(logged.logLines).toEqual(["VALUE_CONVERTER failed at orders-0@2"]);
  });

  it("keeps the bad record in the dead-letter topic with the context headers the run saw", () => {
    const result = convertBatch(
      records,
      { errorsTolerance: "all", deadLetterTopic: "orders-dlq", logEnable: true },
      jsonConvert,
    );
    expect(result.deadLettered).toEqual([
      {
        topic: "orders-dlq",
        key: "o-3",
        value: `{"order":"o-3","amount":`,
        headers: {
          "__connect.errors.topic": "orders",
          "__connect.errors.partition": "0",
          "__connect.errors.offset": "2",
          "__connect.errors.stage": "VALUE_CONVERTER",
          "__connect.errors.exception.class.name": "org.apache.kafka.connect.errors.DataException",
        },
      },
    ]);
  });
});
