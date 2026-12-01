/**
 * Delivery semantics: which guarantee a consumer gets depends on when it commits its position
 * relative to processing, and which guarantee a producer gets depends on what the broker does
 * with a retried send. This file shows the three consumer loops of a Kafka consume-transform-
 * produce service and an in-memory partition that follows the broker rules they rely on.
 *
 * Settings (processor.properties): enable.auto.commit=false so the loop decides when to commit,
 * enable.idempotence=true and acks=all so producer retries add no copies, transactional.id for
 * the exactly-once loop, and isolation.level=read_committed for every consumer of the output.
 * https://kafka.apache.org/41/design/design/ (Message Delivery Semantics)
 */

export interface InputRecord {
  readonly offset: number;
  readonly value: string;
}

/** A consumer of one partition with automatic commits turned off. */
export interface PartitionConsumer {
  /** The next record after the consumer's position, or undefined when caught up. */
  poll(): Promise<InputRecord | undefined>;
  /** commitSync: the group restarts from `nextOffset` after a crash. */
  commitSync(nextOffset: number): Promise<void>;
}

/** Does the work for one record: writes output, calls other services, sends mail. */
export type Handler = (record: InputRecord) => Promise<void>;

/**
 * At most once: commit, then process. A crash after the commit and before processing finishes
 * skips the record for good; the restarted consumer begins after it.
 */
export async function processAtMostOnce(
  consumer: PartitionConsumer,
  handle: Handler,
): Promise<boolean> {
  const record = await consumer.poll();
  if (!record) return false;
  await consumer.commitSync(record.offset + 1);
  await handle(record);
  return true;
}

/**
 * At least once: process, then commit. A crash after processing and before the commit makes the
 * restarted consumer read the record again, so the handler must tolerate repeats
 * (see the idempotent-consumer entry).
 */
export async function processAtLeastOnce(
  consumer: PartitionConsumer,
  handle: Handler,
): Promise<boolean> {
  const record = await consumer.poll();
  if (!record) return false;
  await handle(record);
  await consumer.commitSync(record.offset + 1);
  return true;
}

/** The KafkaProducer calls the exactly-once loop uses, with transactional.id set. */
export interface TransactionalProducer {
  beginTransaction(): void;
  /** send() to the output topic inside the open transaction. */
  send(value: string): Promise<void>;
  /** sendOffsetsToTransaction: the input position commits only if the transaction commits. */
  sendOffsetsToTransaction(nextOffset: number): Promise<void>;
  commitTransaction(): Promise<void>;
  abortTransaction(): Promise<void>;
}

/**
 * Exactly once inside Kafka: the output records and the input position commit in one
 * transaction. A crash before commitTransaction leaves the output aborted (read_committed
 * consumers never see it) and the position unmoved, so the retry writes the only visible copy.
 *
 * `handle` gets `send` for output records. Anything else it does (an HTTP call, an email) is not
 * part of the transaction and runs again on the retry.
 */
export async function processExactlyOnceInKafka(
  consumer: PartitionConsumer,
  producer: TransactionalProducer,
  handle: (record: InputRecord, send: (value: string) => Promise<void>) => Promise<void>,
): Promise<boolean> {
  const record = await consumer.poll();
  if (!record) return false;
  producer.beginTransaction();
  try {
    await handle(record, (value) => producer.send(value));
    await producer.sendOffsetsToTransaction(record.offset + 1);
    await producer.commitTransaction();
  } catch (error) {
    await producer.abortTransaction();
    throw error;
  }
  return true;
}

/* ---------- The broker rules, in memory ---------- */

export type TransactionState = "open" | "committed" | "aborted";

export interface LogRecord {
  readonly offset: number;
  readonly value: string;
  /** Present for records written inside a transaction. */
  readonly transactionId?: string;
}

export type AppendResult = "appended" | "duplicate";

export interface ProducerBatch {
  /** Assigned to the producer by the broker when idempotence is on. */
  readonly producerId: number;
  /** Per producer and partition, starting at 0. A retry resends the same number. */
  readonly sequence: number;
}

export type IsolationLevel = "read_uncommitted" | "read_committed";

/**
 * One partition of a topic with the two rules exactly-once relies on:
 * - Idempotent producer (KIP-98): the broker tracks sequence numbers per producer id and
 *   partition. A lower number is a duplicate the producer can ignore, so it is not appended
 *   again; a gap is an error (OutOfOrderSequenceException in the client). This model keeps only
 *   the last number; a real broker keeps the last 5 batches per producer, which is why
 *   idempotence needs max.in.flight.requests.per.connection <= 5.
 * - Transactions: records of an open transaction are held back from read_committed readers,
 *   and records of an aborted transaction are never returned to them.
 */
export class PartitionLog {
  private readonly records: LogRecord[] = [];
  private readonly lastSequence: Record<number, number> = {};
  private readonly transactions: Record<string, TransactionState> = {};

  append(value: string, batch?: ProducerBatch, transactionId?: string): AppendResult {
    if (batch) {
      const last = this.lastSequence[batch.producerId] ?? -1;
      if (batch.sequence <= last) return "duplicate";
      if (batch.sequence !== last + 1) throw new Error("OutOfOrderSequenceException");
      this.lastSequence[batch.producerId] = batch.sequence;
    }
    if (transactionId !== undefined) this.transactions[transactionId] ??= "open";
    this.records.push({
      offset: this.records.length,
      value,
      ...(transactionId === undefined ? {} : { transactionId }),
    });
    return "appended";
  }

  /** The coordinator's commit or abort marker for every record of the transaction. */
  endTransaction(transactionId: string, result: "committed" | "aborted"): void {
    if (this.transactions[transactionId] === "open") this.transactions[transactionId] = result;
  }

  transactionState(transactionId: string): TransactionState | undefined {
    return this.transactions[transactionId];
  }

  /**
   * What a consumer with this isolation.level reads, in offset order. read_committed stops at
   * the first record of a still-open transaction (the last stable offset).
   */
  read(isolation: IsolationLevel): readonly LogRecord[] {
    if (isolation === "read_uncommitted") return [...this.records];
    const visible: LogRecord[] = [];
    for (const record of this.records) {
      if (record.transactionId === undefined) {
        visible.push(record);
        continue;
      }
      const state = this.transactions[record.transactionId];
      if (state === "open") break;
      if (state === "committed") visible.push(record);
    }
    return visible;
  }
}
