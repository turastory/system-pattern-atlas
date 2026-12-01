import type {
  ConsumerDatabase,
  ConsumerTransaction,
  Delivery,
  Message,
  Source,
} from "@/snippets/idempotent-consumer/idempotentConsumer";

/** Thrown to stand for the consumer process dying at a chosen point. */
export class Crash extends Error {
  constructor(readonly at: string) {
    super(`crash after ${at}`);
  }
}

interface Account {
  balanceCents: number;
  version: number;
}

/**
 * In-memory database with transactions: writes are buffered and applied on COMMIT, dropped on
 * ROLLBACK. Statements follow processed_messages.sql. `processedAt` uses `clock()`.
 */
export class FakeConsumerDb implements ConsumerDatabase {
  readonly processed = new Map<string, number>();
  readonly accounts = new Map<string, Account>();
  /** Called right after a COMMIT; throw Crash from it to die between COMMIT and ack. */
  afterCommit: () => void = () => undefined;

  constructor(private readonly clock: () => number = () => 0) {}

  async transaction<T>(work: (tx: ConsumerTransaction) => Promise<T>): Promise<T> {
    const writes: (() => void)[] = [];
    const processed = new Set<string>();
    const accounts = new Map<string, Account>();
    const read = (id: string): Account =>
      accounts.get(id) ?? { ...(this.accounts.get(id) ?? { balanceCents: 0, version: 0 }) };
    const tx: ConsumerTransaction = {
      markProcessed: async (consumer, messageId) => {
        const key = `${consumer}\u0000${messageId}`;
        if (this.processed.has(key) || processed.has(key)) return false;
        processed.add(key);
        writes.push(() => this.processed.set(key, this.clock()));
        return true;
      },
      credit: async (accountId, amountCents) => {
        const account = read(accountId);
        accounts.set(accountId, { ...account, balanceCents: account.balanceCents + amountCents });
      },
      setIfNewer: async (accountId, balanceCents, version) => {
        if (read(accountId).version >= version) return false;
        accounts.set(accountId, { balanceCents, version });
        return true;
      },
    };
    const result = await work(tx); // a throw here is a ROLLBACK: nothing is applied
    for (const write of writes) write();
    for (const [id, account] of accounts) this.accounts.set(id, account);
    this.afterCommit();
    return result;
  }

  async purgeOlderThan(retentionMs: number): Promise<number> {
    let deleted = 0;
    for (const [key, at] of this.processed) {
      if (at < this.clock() - retentionMs) {
        this.processed.delete(key);
        deleted += 1;
      }
    }
    return deleted;
  }

  balance(accountId: string): number {
    return this.accounts.get(accountId)?.balanceCents ?? 0;
  }
}

/**
 * One Kafka-like partition: deliveries go in offset order from the committed offset, ack
 * commits offset + 1, and after a crash reading starts again at the committed offset.
 */
export class FakePartition implements Source {
  committed = 0;
  private position = 0;
  deliveries = 0;

  constructor(readonly messages: readonly Message[]) {}

  async next(): Promise<Delivery | undefined> {
    const offset = this.position;
    const message = this.messages[offset];
    if (!message) return undefined;
    this.position += 1;
    this.deliveries += 1;
    return {
      message,
      ack: async () => {
        this.committed = offset + 1;
      },
    };
  }

  /** The consumer restarted: read again from the last committed offset. */
  restart(): void {
    this.position = this.committed;
  }
}
