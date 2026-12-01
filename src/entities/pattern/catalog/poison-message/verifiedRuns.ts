// Summary of research/verify/poison-message/results.tsv (run.sh, Kafka Connect 4.1.1 standalone
// with FileStreamSinkConnector). simulation.test.ts compares it with results.tsv.
// The run produced all six records before the connector started, so they came in one batch.

export const VERIFIED = {
  date: "2026-12-01",
  image: "apache/kafka:4.1.1",
  records: ["o-1", "o-2", "o-3", "o-4", "o-5", "o-6"],
  poisonOffset: 2,
  variants: {
    /** errors.* lines removed: errors.tolerance=none by default. */
    none: {
      taskStateFirst: "FAILED",
      sinkLinesFirst: 0,
      trace: "Tolerance exceeded in error handler",
      taskStateAfterRestart: "FAILED",
      sinkLinesAfterRestart: 0,
      taskFailuresLogged: 2,
    },
    /** orders-sink.properties with errors.tolerance=none: dead-letter topic and log still set. */
    noneDlq: {
      taskState: "FAILED",
      dlqRecords: 1,
      errorLogLines: 1,
      taskStateAfterRestart: "FAILED",
      dlqRecordsAfterRestart: 2,
    },
    /** errors.tolerance=all, errors.log.enable=true, no dead-letter topic. */
    allLog: {
      taskState: "RUNNING",
      sinkOrders: ["o-1", "o-2", "o-4", "o-5", "o-6"],
      errorLogLines: 1,
    },
    /** orders-sink.properties as published. */
    allDlq: {
      taskState: "RUNNING",
      sinkLines: 5,
      dlqRecords: 1,
      headers: {
        "__connect.errors.topic": "orders",
        "__connect.errors.partition": "0",
        "__connect.errors.offset": "2",
        "__connect.errors.stage": "VALUE_CONVERTER",
        "__connect.errors.exception.class.name": "org.apache.kafka.connect.errors.DataException",
      },
    },
  },
} as const;
