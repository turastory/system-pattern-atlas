/**
 * Duplicate processing in a Kafka billing consumer, and the two guards it needs.
 *
 * Kafka delivers at least once: a consumer that is removed from its group (it didn't call poll()
 * within max.poll.interval.ms) or that crashes before commitSync() leaves its records to another
 * member, which reads them again from the last committed offset and charges them again.
 *
 * 1. Size the batch so one poll's records finish inside max.poll.interval.ms (pollBudgetFits).
 * 2. Charge with an idempotency key derived from the record, so a replay moves money once
 *    (ChargeLedger stands for the payment provider's side of that key).
 *
 * Kafka 4.1 consumer configs: https://kafka.apache.org/41/configuration/consumer-configs/
 */

export interface PollBudget {
  /** max.poll.records: the most records one poll() returns (default 500). */
  readonly maxPollRecords: number;
  /** The slowest a single record can take, e.g. the payment call's timeout. */
  readonly slowestRecordMs: number;
  /** max.poll.interval.ms: the longest gap between poll() calls (default 300000). */
  readonly maxPollIntervalMs: number;
}

/** Whether a full batch of slowest-case records still finishes before the poll deadline. */
export function pollBudgetFits(budget: PollBudget): boolean {
  return budget.maxPollRecords * budget.slowestRecordMs < budget.maxPollIntervalMs;
}

/** The largest max.poll.records that fits the budget (at least 1). */
export function maxRecordsThatFit(slowestRecordMs: number, maxPollIntervalMs: number): number {
  return Math.max(1, Math.ceil(maxPollIntervalMs / slowestRecordMs) - 1);
}

export interface OrderRecord {
  readonly topic: string;
  readonly partition: number;
  readonly offset: number;
  /** The order id, which is also the record key. */
  readonly key: string;
}

/**
 * Idempotency key for the charge. It comes from the order, not from the delivery: a redelivered
 * record, a retried HTTP call and a re-published outbox row all carry the same order id.
 */
export function idempotencyKeyFor(record: Pick<OrderRecord, "key">): string {
  return `charge:${record.key}`;
}

export type ChargeOutcome =
  /** Money moved. */
  | "charged"
  /** The key was seen before; the provider returned the first result and moved nothing. */
  | "replayed";

/** The payment provider's record of charges, keyed by idempotency key when the caller sends one. */
export class ChargeLedger {
  private readonly keys = new Set<string>();
  private readonly perOrder = new Map<string, number>();

  /** Applies one charge request. Without a key every request moves money. */
  charge(orderId: string, idempotencyKey?: string): ChargeOutcome {
    if (idempotencyKey !== undefined) {
      if (this.keys.has(idempotencyKey)) return "replayed";
      this.keys.add(idempotencyKey);
    }
    this.perOrder.set(orderId, (this.perOrder.get(orderId) ?? 0) + 1);
    return "charged";
  }

  /** Times money moved for this order. */
  timesCharged(orderId: string): number {
    return this.perOrder.get(orderId) ?? 0;
  }

  /** Charges beyond the first, summed over orders: the double charges customers see. */
  duplicateCharges(): number {
    let extra = 0;
    for (const times of this.perOrder.values()) extra += Math.max(0, times - 1);
    return extra;
  }
}
