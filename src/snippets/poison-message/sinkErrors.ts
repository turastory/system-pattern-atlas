/**
 * How a Kafka Connect sink task treats a record it can't convert, by errors.* settings.
 *
 * Connect converts every record of a poll batch before it hands the batch to the connector's
 * put(). A failed record is first reported: errors.log.enable logs it and
 * errors.deadletterqueue.topic.name gets a copy with __connect.errors.* headers. Then
 * errors.tolerance decides. With none (the default) the task fails, none of the batch is
 * written, and a restart reads the same offset, reports it again and fails again. With all the
 * record is skipped and the batch goes on.
 *
 * Kafka 4.1 sink connector configs: https://kafka.apache.org/41/configuration/kafka-connect-configs/
 * Checked against Kafka Connect 4.1.1 by research/verify/poison-message/run.sh.
 */

export type ErrorsTolerance = "none" | "all";

export interface SinkErrorConfig {
  /** errors.tolerance (default none). */
  readonly errorsTolerance: ErrorsTolerance;
  /** errors.deadletterqueue.topic.name; empty means no dead-letter topic (default). */
  readonly deadLetterTopic: string;
  /** errors.log.enable (default false). */
  readonly logEnable: boolean;
}

export const DEFAULT_SINK_ERRORS: SinkErrorConfig = {
  errorsTolerance: "none",
  deadLetterTopic: "",
  logEnable: false,
};

export interface SinkRecord {
  readonly topic: string;
  readonly partition: number;
  readonly offset: number;
  readonly key: string;
  /** The raw value bytes, as text. */
  readonly value: string;
}

export interface DeadLetterRecord {
  readonly topic: string;
  readonly key: string;
  readonly value: string;
  /** Present with errors.deadletterqueue.context.headers.enable=true. */
  readonly headers: Readonly<Record<string, string>>;
}

export interface BatchResult<T> {
  /** What put() receives. */
  readonly converted: readonly { readonly record: SinkRecord; readonly value: T }[];
  readonly skipped: readonly SinkRecord[];
  readonly deadLettered: readonly DeadLetterRecord[];
  readonly logLines: readonly string[];
}

/** The task fails: Connect reports "Tolerance exceeded in error handler". */
export class ToleranceExceededError extends Error {
  constructor(
    readonly record: SinkRecord,
    readonly reason: unknown,
    /** What was reported before the task failed, the failing record included. */
    readonly reported: Pick<BatchResult<unknown>, "deadLettered" | "logLines">,
  ) {
    super("Tolerance exceeded in error handler");
    this.name = "ToleranceExceededError";
  }
}

/** JsonConverter with schemas.enable=false, reduced to parsing. */
export function jsonConvert(value: string): unknown {
  return JSON.parse(value);
}

/** Converts a poll batch the way a sink task does before put(). */
export function convertBatch<T>(
  records: readonly SinkRecord[],
  config: SinkErrorConfig,
  convert: (value: string) => T,
): BatchResult<T> {
  const converted: { record: SinkRecord; value: T }[] = [];
  const skipped: SinkRecord[] = [];
  const deadLettered: DeadLetterRecord[] = [];
  const logLines: string[] = [];

  for (const record of records) {
    let value: T;
    try {
      value = convert(record.value);
    } catch (error) {
      if (config.logEnable) {
        // Connect logs the error with the failed stage and class. For a sink record,
        // errors.log.include.messages=true adds its topic, partition, offset and timestamp,
        // never its key or value; this line shows the position either way.
        logLines.push(
          `VALUE_CONVERTER failed at ${record.topic}-${record.partition}@${record.offset}`,
        );
      }
      if (config.deadLetterTopic) {
        deadLettered.push({
          topic: config.deadLetterTopic,
          key: record.key,
          value: record.value,
          headers: {
            "__connect.errors.topic": record.topic,
            "__connect.errors.partition": String(record.partition),
            "__connect.errors.offset": String(record.offset),
            "__connect.errors.stage": "VALUE_CONVERTER",
            "__connect.errors.exception.class.name":
              "org.apache.kafka.connect.errors.DataException",
          },
        });
      }
      if (config.errorsTolerance === "none") {
        throw new ToleranceExceededError(record, error, { deadLettered, logLines });
      }
      skipped.push(record);
      continue;
    }
    converted.push({ record, value });
  }
  return { converted, skipped, deadLettered, logLines };
}
