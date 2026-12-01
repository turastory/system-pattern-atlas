/**
 * Shuffle sharding and fair queuing for a shared server, after Kubernetes API Priority and
 * Fairness (sources in research/claims/noisy-neighbor.tsv):
 *
 * - The server runs at most `concurrencyLimit` requests at once (seats).
 * - A request that finds no free seat waits in one of `queues` queues. Its flow (here, the
 *   tenant) is hashed, and the hash deals a hand of `handSize` queues; the request joins the
 *   shortest queue in that hand. A busy tenant can fill only its own hand, and another tenant
 *   is stuck behind it only when every queue in its hand is in that busy hand too.
 * - When every seat is taken, a queue already holding `queueLengthLimit` requests rejects the
 *   next one (HTTP 429 in Kubernetes).
 * - A free seat goes to the next non-empty queue in turn (round robin), so every waiting tenant
 *   makes progress. Kubernetes instead picks the queue whose oldest request has the earliest
 *   virtual finish time; with equal-cost requests on busy queues the two orders are close, but
 *   not the same.
 *
 * `dealHand` is Kubernetes' Dealer.Deal. Kubernetes hashes the flow with SHA-256; this example
 * uses 64-bit FNV-1a so that it needs no crypto library.
 */

export interface QueuingConfig {
  /** `queues`: queues at this priority level (Kubernetes default 64); 1 turns fairness off. */
  readonly queues: number;
  /** `handSize`: queues dealt to each flow (Kubernetes default 8). */
  readonly handSize: number;
  /** `queueLengthLimit`: requests a queue may hold (Kubernetes default 50). */
  readonly queueLengthLimit: number;
  /** Requests that may run at once. */
  readonly concurrencyLimit: number;
}

/** 64-bit FNV-1a of a string's UTF-8 bytes. */
export function flowHash(flow: string): bigint {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(flow)) {
    hash ^= BigInt(byte);
    hash = (hash * 0x100000001b3n) & 0xffffffffffffffffn;
  }
  return hash;
}

/** Deals `handSize` distinct cards from a deck of `deckSize`, like Kubernetes' Dealer.Deal. */
export function dealHand(hashValue: bigint, deckSize: number, handSize: number): number[] {
  const remainders: number[] = [];
  let value = hashValue;
  for (let i = 0; i < handSize; i += 1) {
    const size = BigInt(deckSize - i);
    remainders.push(Number(value % size));
    value /= size;
  }
  return remainders.map((remainder, i) => {
    let card = remainder;
    for (let j = i; j > 0; j -= 1) if (card >= (remainders[j - 1] as number)) card += 1;
    return card;
  });
}

export type Admission = "running" | "queued" | "rejected";

export class FairQueueSet<T> {
  readonly queues: T[][];
  private running = 0;
  private enqueues = 0;
  private nextQueue = 0;

  constructor(readonly config: QueuingConfig) {
    this.queues = Array.from({ length: config.queues }, () => []);
  }

  get seatsInUse(): number {
    return this.running;
  }

  /** The queues a flow may use. */
  hand(flow: string): number[] {
    return dealHand(flowHash(flow), this.config.queues, this.config.handSize);
  }

  /** Admits a request: it runs now, waits in a queue, or is rejected. */
  admit(flow: string, item: T): { admission: Admission; queue: number } {
    const queue = this.shortestInHand(flow);
    const waiting = this.queues[queue] as T[];
    // Rejected only when every seat is taken and the chosen queue is full, as in Kubernetes.
    if (
      this.running >= this.config.concurrencyLimit &&
      waiting.length >= this.config.queueLengthLimit
    )
      return { admission: "rejected", queue };
    waiting.push(item);
    // With a free seat every queue is empty, so this starts the new request at once.
    const started = this.dispatch();
    return { admission: started.includes(item) ? "running" : "queued", queue };
  }

  /** A running request finished; returns the waiting requests that take the free seats. */
  finish(): T[] {
    this.running -= 1;
    return this.dispatch();
  }

  /** Fills free seats from the queues in turn. */
  dispatch(): T[] {
    const started: T[] = [];
    while (this.running < this.config.concurrencyLimit) {
      const queue = this.nextNonEmpty();
      if (queue === null) break;
      started.push((this.queues[queue] as T[]).shift() as T);
      this.running += 1;
      this.nextQueue = (queue + 1) % this.queues.length;
    }
    return started;
  }

  private shortestInHand(flow: string): number {
    const hand = this.hand(flow);
    // Kubernetes starts the scan at a rotating offset, so ties do not always pick the same queue.
    const offset = this.enqueues % hand.length;
    this.enqueues += 1;
    let best = hand[offset] as number;
    for (let i = 1; i < hand.length; i += 1) {
      const queue = hand[(offset + i) % hand.length] as number;
      if ((this.queues[queue] as T[]).length < (this.queues[best] as T[]).length) best = queue;
    }
    return best;
  }

  private nextNonEmpty(): number | null {
    for (let i = 0; i < this.queues.length; i += 1) {
      const queue = (this.nextQueue + i) % this.queues.length;
      if ((this.queues[queue] as T[]).length > 0) return queue;
    }
    return null;
  }
}
