/**
 * Idempotent consumer: under at-least-once delivery the same message can arrive again (the
 * consumer crashed after applying it but before acknowledging it). The consumer records each
 * message id in the same transaction as the message's effect and skips ids it has recorded.
 * Where the effect can carry its own guard (an upsert, a conditional update), no record is needed.
 *
 * Tables and statements (PostgreSQL): processed_messages.sql. The database and the broker sit
 * behind small interfaces, so any driver and client fit; tests use fakes.
 */

export interface Message {
  /** Set once by the producer and kept on every redelivery (e.g. the outbox row id). */
  readonly id: string;
  readonly accountId: string;
  /** Points to add, for effects that are not idempotent by themselves. */
  readonly amountCents: number;
  /** The account's balance and version after this event, for the conditional update. */
  readonly balanceCents: number;
  readonly version: number;
}

export interface ConsumerTransaction {
  /**
   * INSERT INTO processed_messages (consumer, message_id) VALUES ($1, $2) ON CONFLICT DO NOTHING
   * True when the row was inserted (first time), false when the id was already recorded.
   */
  markProcessed(consumer: string, messageId: string): Promise<boolean>;
  /** UPDATE accounts SET balance_cents = balance_cents + $2 WHERE id = $1 (not idempotent) */
  credit(accountId: string, amountCents: number): Promise<void>;
  /**
   * UPDATE accounts SET balance_cents = $2, version = $3 WHERE id = $1 AND version < $3
   * True when it changed the row; a repeat or an older event changes nothing.
   */
  setIfNewer(accountId: string, balanceCents: number, version: number): Promise<boolean>;
}

export interface ConsumerDatabase {
  /** Runs `work` in one transaction: COMMIT when it resolves, ROLLBACK when it throws. */
  transaction<T>(work: (tx: ConsumerTransaction) => Promise<T>): Promise<T>;
}

export type Result = "applied" | "duplicate";

/**
 * Applies a message's effect at most once per (consumer, message id). The id and the effect
 * commit together: a crash before COMMIT leaves neither, so the redelivered copy is applied,
 * and a crash after COMMIT leaves both, so the copy is skipped.
 */
export async function processOnce(
  db: ConsumerDatabase,
  consumer: string,
  message: Message,
  apply: (tx: ConsumerTransaction, message: Message) => Promise<void>,
): Promise<Result> {
  return db.transaction(async (tx) => {
    if (!(await tx.markProcessed(consumer, message.id))) return "duplicate";
    await apply(tx, message);
    return "applied";
  });
}

/** An effect that needs the record above: adding twice gives the wrong balance. */
export const creditPoints = (tx: ConsumerTransaction, message: Message) =>
  tx.credit(message.accountId, message.amountCents);

/**
 * Natural idempotency: the event carries the resulting state and its version, and the update
 * only moves forward. A repeat, or an older event that arrives late, changes nothing, so no
 * processed_messages row is needed. This works only for events that carry the full new state.
 */
export async function applySnapshot(db: ConsumerDatabase, message: Message): Promise<Result> {
  return db.transaction(async (tx) =>
    (await tx.setIfNewer(message.accountId, message.balanceCents, message.version))
      ? "applied"
      : "duplicate",
  );
}

/* ---------- The consume loop: acknowledge only after COMMIT ---------- */

export interface Delivery {
  readonly message: Message;
  /** Kafka: commit offset + 1. SQS: DeleteMessage with the receipt handle. */
  ack(): Promise<void>;
}

export interface Source {
  /** The next delivery, or undefined when nothing is waiting. */
  next(): Promise<Delivery | undefined>;
}

/**
 * Processes deliveries until the source is empty. The ack comes after the transaction commits:
 * acking first would lose the message on a crash (at-most-once). The price is that a crash
 * between COMMIT and ack delivers the message again, which processOnce then skips.
 */
export async function consume(
  source: Source,
  handle: (message: Message) => Promise<Result>,
): Promise<Record<Result, number>> {
  const counts: Record<Result, number> = { applied: 0, duplicate: 0 };
  for (let delivery = await source.next(); delivery; delivery = await source.next()) {
    counts[await handle(delivery.message)] += 1;
    await delivery.ack();
  }
  return counts;
}

/* ---------- Retention ---------- */

/**
 * Old ids are deleted by a periodic job so the table stays small. A copy that arrives after its
 * id was purged is applied again, so the retention must exceed the longest time a redelivery can
 * take: the broker's message retention, or how far back you may ever reset a consumer's offset.
 */
export interface ProcessedStore {
  /** DELETE FROM processed_messages WHERE processed_at < now() - $1::interval; returns rows deleted */
  purgeOlderThan(retentionMs: number): Promise<number>;
}
