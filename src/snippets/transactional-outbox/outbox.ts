/**
 * Transactional outbox: the order row and the message go into one local transaction, and a
 * separate relay publishes the message afterwards. The database and the broker sit behind small
 * interfaces, so any driver and broker client fit, and tests use fakes.
 *
 * Tables (PostgreSQL). The outbox columns use the default names of Debezium's Outbox Event
 * Router, so the same table also works with the CDC relay in debezium-outbox-connector.json.
 * `sent_at` is only for the polling relay below; a CDC relay never updates outbox rows.
 *
 *   CREATE TABLE orders (
 *     id          uuid PRIMARY KEY,
 *     customer_id text NOT NULL,
 *     total_cents bigint NOT NULL
 *   );
 *   CREATE TABLE outbox (
 *     id            uuid PRIMARY KEY,         -- message id; consumers deduplicate on it
 *     aggregatetype varchar(255) NOT NULL,    -- topic: outbox.event.<aggregatetype>
 *     aggregateid   varchar(255) NOT NULL,    -- message key: keeps one order's events in order
 *     type          varchar(255) NOT NULL,
 *     payload       jsonb NOT NULL,
 *     created_at    timestamptz NOT NULL DEFAULT now(),
 *     sent_at       timestamptz
 *   );
 *   CREATE TABLE processed_messages (message_id uuid PRIMARY KEY);  -- on the consumer's side
 */

export interface Order {
  readonly id: string;
  readonly customerId: string;
  readonly totalCents: number;
}

export interface OutboxMessage {
  readonly id: string;
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly type: string;
  /** JSON text. */
  readonly payload: string;
}

/* ---------- 1. Write the order and the message in one transaction ---------- */

export interface OrderTransaction {
  /** INSERT INTO orders (id, customer_id, total_cents) VALUES ($1, $2, $3) */
  insertOrder(order: Order): Promise<void>;
  /** INSERT INTO outbox (id, aggregatetype, aggregateid, type, payload) VALUES ($1, ...) */
  insertOutbox(message: OutboxMessage): Promise<void>;
}

export interface OrderDatabase {
  /** Runs `work` in one transaction: COMMIT when it resolves, ROLLBACK when it throws. */
  transaction<T>(work: (tx: OrderTransaction) => Promise<T>): Promise<T>;
}

/**
 * Saves the order and its OrderCreated message together. Nothing is sent to the broker here:
 * if the transaction rolls back, the message is gone with the order, and if it commits, the
 * relay will find the message.
 */
export async function placeOrder(
  db: OrderDatabase,
  order: Order,
  newId: () => string = () => globalThis.crypto.randomUUID(),
): Promise<OutboxMessage> {
  return db.transaction(async (tx) => {
    await tx.insertOrder(order);
    const message: OutboxMessage = {
      id: newId(),
      aggregateType: "order",
      aggregateId: order.id,
      type: "OrderCreated",
      payload: JSON.stringify(order),
    };
    await tx.insertOutbox(message);
    return message;
  });
}

/* ---------- 2. Polling relay: publish, then mark sent ---------- */

export interface OutboxStore {
  /**
   * Oldest unsent messages first:
   * SELECT id, aggregatetype, aggregateid, type, payload FROM outbox
   *  WHERE sent_at IS NULL ORDER BY created_at, id LIMIT $1
   */
  fetchUnsent(limit: number): Promise<readonly OutboxMessage[]>;
  /** UPDATE outbox SET sent_at = now() WHERE id = $1 */
  markSent(id: string): Promise<void>;
}

export interface Publisher {
  /** Resolves only after the broker has acknowledged (stored) the message. */
  publish(topic: string, key: string, message: OutboxMessage): Promise<void>;
}

/** The topic Debezium's Outbox Event Router picks by default, so both relays agree. */
export function topicFor(message: OutboxMessage): string {
  return `outbox.event.${message.aggregateType}`;
}

/**
 * One polling pass. Publishing comes before marking sent, so a crash between the two leaves the
 * row unsent and the next pass publishes it again: at-least-once, never lost. The pass stops at
 * the first failure, so a later message never overtakes an earlier one.
 */
export async function relayOnce(
  store: OutboxStore,
  publisher: Publisher,
  batchSize = 100,
): Promise<number> {
  const messages = await store.fetchUnsent(batchSize);
  for (const message of messages) {
    await publisher.publish(topicFor(message), message.aggregateId, message);
    await store.markSent(message.id);
  }
  return messages.length;
}

export interface RelayOptions {
  /** How long to wait after a pass that found less than a full batch. */
  readonly pollIntervalMs: number;
  readonly batchSize?: number;
  readonly signal: AbortSignal;
  readonly sleep?: (ms: number) => Promise<void>;
}

/** Runs the relay until `signal` aborts. Run one relay per outbox to keep the order. */
export async function runRelay(
  store: OutboxStore,
  publisher: Publisher,
  { pollIntervalMs, batchSize = 100, signal, sleep = defaultSleep }: RelayOptions,
): Promise<void> {
  while (!signal.aborted) {
    let sent = 0;
    try {
      sent = await relayOnce(store, publisher, batchSize);
    } catch {
      // The unsent rows stay in the outbox; the next pass retries them.
    }
    if (sent < batchSize) await sleep(pollIntervalMs);
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* ---------- 3. Idempotent consumer ---------- */

export interface ConsumerTransaction {
  /**
   * INSERT INTO processed_messages (message_id) VALUES ($1) ON CONFLICT DO NOTHING
   * Resolves false when the id was already there (PostgreSQL reports 0 rows inserted).
   */
  recordProcessed(messageId: string): Promise<boolean>;
}

export interface ConsumerDatabase<Tx extends ConsumerTransaction> {
  transaction<T>(work: (tx: Tx) => Promise<T>): Promise<T>;
}

/**
 * Applies a message at most once per message id. The id and the effect commit together, so a
 * crash before COMMIT leaves neither, and the redelivered copy is applied then.
 */
export async function handleOnce<Tx extends ConsumerTransaction>(
  db: ConsumerDatabase<Tx>,
  message: OutboxMessage,
  apply: (tx: Tx, message: OutboxMessage) => Promise<void>,
): Promise<"applied" | "duplicate"> {
  return db.transaction(async (tx) => {
    if (!(await tx.recordProcessed(message.id))) return "duplicate";
    await apply(tx, message);
    return "applied";
  });
}
