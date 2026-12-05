/**
 * Single-decree Paxos as Lamport's "Paxos Made Simple" describes it, extended to a log of
 * instances the way its section 3 runs Multi-Paxos: an acceptor's promise covers every instance
 * from a given one on, so a stable leader runs phase 1 once and then only phase 2.
 *
 * The acceptor keeps the highest proposal number it promised and, per instance, the
 * highest-numbered proposal it accepted. Lamport requires it to record its response in stable
 * storage before sending it; persisting is left to the caller here.
 */

/** A proposal number. Proposers draw from disjoint sets (round, proposer). */
export interface Ballot {
  readonly round: number;
  readonly proposer: number;
}

export const ZERO: Ballot = { round: 0, proposer: 0 };

/** Orders ballots by round, then by proposer id. */
export function less(a: Ballot, b: Ballot): boolean {
  return a.round !== b.round ? a.round < b.round : a.proposer < b.proposer;
}

export const ballotText = (b: Ballot) => `${b.round}.${b.proposer}`;

export interface Proposal {
  readonly ballot: Ballot;
  readonly value: string;
}

/** The answer to a prepare request: every proposal accepted in the instances it covers. */
export interface Promise {
  readonly ok: boolean;
  readonly promised: Ballot;
  readonly accepted: ReadonlyMap<number, Proposal>;
}

export class Acceptor {
  promised: Ballot = ZERO;
  readonly log = new Map<number, Proposal>();

  /**
   * Phase 1b: promise `n` for every instance from `from` on, only when `n` is greater than any
   * number already promised, and report what was accepted in those instances.
   */
  prepare(n: Ballot, from: number): Promise {
    if (!less(this.promised, n)) return { ok: false, promised: this.promised, accepted: new Map() };
    this.promised = n;
    const accepted = new Map([...this.log].filter(([instance]) => instance >= from));
    return { ok: true, promised: n, accepted };
  }

  /** Phase 2b: accept unless a number greater than `n` was promised. */
  accept(n: Ballot, instance: number, value: string): boolean {
    if (less(n, this.promised)) return false;
    this.promised = n;
    this.log.set(instance, { ballot: n, value });
    return true;
  }
}

/**
 * The proposer's rule from phase 2a: among the promises, the value of the highest-numbered
 * proposal accepted in `instance`, or `own` when none of them reported one.
 */
export function valueFor(promises: readonly Promise[], instance: number, own: string) {
  let best: Proposal | undefined;
  for (const promise of promises) {
    const proposal = promise.accepted.get(instance);
    if (proposal && (!best || less(best.ballot, proposal.ballot))) best = proposal;
  }
  return { value: best?.value ?? own, gaveUp: best !== undefined && best.value !== own };
}

/** Sends one request to acceptor `to`; `undefined` means no answer. */
export interface Transport {
  prepare(to: number, n: Ballot, from: number): Promise | undefined;
  accept(to: number, n: Ballot, instance: number, value: string): boolean | undefined;
}

export class Proposer {
  private round = 0;

  constructor(
    readonly id: number,
    readonly acceptors: number,
  ) {}

  get majority() {
    return Math.floor(this.acceptors / 2) + 1;
  }

  /** A ballot higher than any this proposer used and higher than `seen`. */
  nextBallot(seen: Ballot = ZERO): Ballot {
    this.round = Math.max(this.round, seen.round) + 1;
    return { round: this.round, proposer: this.id };
  }

  /** Phase 1 for every instance from `from` on; the promises when a majority gave one. */
  prepare(t: Transport, n: Ballot, from: number): Promise[] | undefined {
    const promises: Promise[] = [];
    for (let to = 0; to < this.acceptors; to++) {
      const promise = t.prepare(to, n, from);
      if (promise?.ok) promises.push(promise);
    }
    return promises.length >= this.majority ? promises : undefined;
  }

  /** Phase 2 for one instance: whether a majority accepted. */
  accept(t: Transport, n: Ballot, instance: number, value: string): boolean {
    let accepted = 0;
    for (let to = 0; to < this.acceptors; to++) if (t.accept(to, n, instance, value)) accepted++;
    return accepted >= this.majority;
  }

  /** Both phases for one instance. The chosen value may be another proposer's. */
  propose(t: Transport, instance: number, own: string): string | undefined {
    const n = this.nextBallot();
    const promises = this.prepare(t, n, instance);
    if (!promises) return undefined;
    const { value } = valueFor(promises, instance, own);
    return this.accept(t, n, instance, value) ? value : undefined;
  }
}

/** In-process acceptors; a down acceptor never answers. Counts requests. */
export class MemoryTransport implements Transport {
  readonly acceptors: Acceptor[];
  readonly down = new Set<number>();
  requests = 0;

  constructor(count: number) {
    this.acceptors = Array.from({ length: count }, () => new Acceptor());
  }

  prepare(to: number, n: Ballot, from: number) {
    this.requests++;
    return this.down.has(to) ? undefined : this.acceptors[to]!.prepare(n, from);
  }

  accept(to: number, n: Ballot, instance: number, value: string) {
    this.requests++;
    return this.down.has(to) ? undefined : this.acceptors[to]!.accept(n, instance, value);
  }
}
