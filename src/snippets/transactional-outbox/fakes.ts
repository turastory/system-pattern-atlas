import type {
  ConsumerDatabase,
  ConsumerTransaction,
  Order,
  OrderDatabase,
  OutboxMessage,
  OutboxStore,
  Publisher,
} from "@/snippets/transactional-outbox/outbox";

/**
 * In-memory stand-ins for the order database, the broker and the consumer's database, with a
 * crash that can be injected right after one named step. Tests of the example and the
 * simulation's cross-check both use them.
 */

/** Steps a crash can follow, named like the simulation's steps. */
export type FakeStep =
  "insert" | "commit" | "poll" | "publish" | "mark-sent" | "consume" | "commit-offset";

/** Thrown to stand for the process dying right after a step. */
export class Crash extends Error {
  constructor(readonly step: FakeStep) {
    super(`crashed after ${step}`);
    this.name = "Crash";
  }
}

interface OutboxRow {
  readonly message: OutboxMessage;
  sent: boolean;
}

interface ConsumerTx extends ConsumerTransaction {
  recordEffect(messageId: string): void;
}

export class FakeWorld {
  readonly orders = new Map<string, Order>();
  readonly outbox: OutboxRow[] = [];
  /** The broker topic, in append order. */
  readonly topic: { readonly key: string; readonly message: OutboxMessage }[] = [];
  readonly processed = new Set<string>();
  /** Message ids whose effect was applied, once per application. */
  readonly applied: string[] = [];
  /** Topic position the consumer has committed. */
  committedOffset = 0;
  deliveries = 0;

  constructor(private crashAfter?: FakeStep) {}

  /** Throws Crash once, the first time `step` completes. */
  crashIfDue(step: FakeStep): void {
    if (this.crashAfter !== step) return;
    this.crashAfter = undefined;
    throw new Crash(step);
  }

  readonly orderDb: OrderDatabase = {
    transaction: async (work) => {
      const orders: Order[] = [];
      const messages: OutboxMessage[] = [];
      const result = await work({
        insertOrder: async (order) => void orders.push(order),
        insertOutbox: async (message) => void messages.push(message),
      });
      // A crash here, before COMMIT, drops the connection and the database rolls back.
      this.crashIfDue("insert");
      for (const order of orders) this.orders.set(order.id, order);
      for (const message of messages) this.outbox.push({ message, sent: false });
      this.crashIfDue("commit");
      return result;
    },
  };

  readonly store: OutboxStore = {
    fetchUnsent: async (limit) => {
      const rows = this.outbox.filter((row) => !row.sent).slice(0, limit);
      this.crashIfDue("poll");
      return rows.map((row) => row.message);
    },
    markSent: async (id) => {
      const row = this.outbox.find((item) => item.message.id === id);
      if (row) row.sent = true;
      this.crashIfDue("mark-sent");
    },
  };

  readonly publisher: Publisher = {
    publish: async (_topic, key, message) => {
      this.topic.push({ key, message });
      this.crashIfDue("publish");
    },
  };

  readonly consumerDb: ConsumerDatabase<ConsumerTx> = {
    transaction: async (work) => {
      const ids: string[] = [];
      const effects: string[] = [];
      const result = await work({
        recordProcessed: async (id) => {
          if (this.processed.has(id) || ids.includes(id)) return false;
          ids.push(id);
          return true;
        },
        recordEffect: (id) => void effects.push(id),
      });
      for (const id of ids) this.processed.add(id);
      this.applied.push(...effects);
      return result;
    },
  };
}
