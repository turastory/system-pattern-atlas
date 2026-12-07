/**
 * Event sourcing for one account: an append-only event store with expected-version checks,
 * state folded from the events, snapshots, upcasting of an old event shape and state as of a
 * time. In memory so it runs anywhere; event-store.sql is the same store in PostgreSQL.
 */

export type EventType = "Opened" | "Deposited" | "Withdrawn";

/** Payload shapes: v1 stored `{ amount }` in won, v2 stores `{ money: { amount, currency } }`. */
export type Payload =
  | { readonly amount: number }
  | { readonly money: { readonly amount: number; readonly currency: string } }
  | Record<string, never>;

export interface NewEvent {
  readonly type: EventType;
  readonly schemaVersion: 1 | 2;
  readonly data: Payload;
}

export interface StoredEvent extends NewEvent {
  readonly stream: string;
  /** Position in the stream, from 1. */
  readonly version: number;
  /** Milliseconds since the epoch. */
  readonly recordedAt: number;
}

/** The stream moved on since the caller loaded it: reload and decide again. */
export class WrongExpectedVersionError extends Error {
  constructor(
    readonly stream: string,
    readonly expected: number,
    readonly actual: number,
  ) {
    super(`wrong expected version: ${stream} is at ${actual}, expected ${expected}`);
    this.name = "WrongExpectedVersionError";
  }
}

export class MemoryEventStore {
  private readonly streams = new Map<string, StoredEvent[]>();

  /** Current version of a stream; 0 when it has no events. */
  version(stream: string): number {
    return this.streams.get(stream)?.length ?? 0;
  }

  /**
   * Appends after checking that the stream is still at `expectedVersion`, and returns the new
   * version. Stored events are never changed or removed.
   */
  append(
    stream: string,
    expectedVersion: number,
    events: readonly NewEvent[],
    recordedAt: number = Date.now(),
  ): number {
    const list = this.streams.get(stream) ?? [];
    if (list.length !== expectedVersion)
      throw new WrongExpectedVersionError(stream, expectedVersion, list.length);
    for (const event of events)
      list.push({ ...event, stream, version: list.length + 1, recordedAt });
    this.streams.set(stream, list);
    return list.length;
  }

  /** Events after `afterVersion`, optionally only those recorded at or before `asOf`. */
  read(stream: string, afterVersion = 0, asOf?: number): readonly StoredEvent[] {
    return (this.streams.get(stream) ?? []).filter(
      (event) => event.version > afterVersion && (asOf === undefined || event.recordedAt <= asOf),
    );
  }
}

export interface Account {
  readonly balance: number;
  readonly version: number;
}

export const EMPTY: Account = { balance: 0, version: 0 };

/** Turns a v1 payload into the v2 shape on read. The stored event stays as it was. */
export function upcast(event: NewEvent): NewEvent {
  if (event.schemaVersion !== 1 || !("amount" in event.data)) return event;
  return {
    ...event,
    schemaVersion: 2,
    data: { money: { amount: event.data.amount, currency: "KRW" } },
  };
}

/** Amount of a v2 payload; 0 when the payload has another shape. */
function amountOf(data: Payload): number {
  return "money" in data ? data.money.amount : 0;
}

/** Applies one event. With `useUpcaster` false, a v1 event reads as an amount of 0. */
export function apply(state: Account, event: NewEvent, useUpcaster = true): Account {
  const read = useUpcaster ? upcast(event) : event;
  const amount = amountOf(read.data);
  const delta = read.type === "Deposited" ? amount : read.type === "Withdrawn" ? -amount : 0;
  return { balance: state.balance + delta, version: state.version + 1 };
}

/** Folds events into a state, starting from `start`. */
export const replay = (events: readonly NewEvent[], start: Account = EMPTY, useUpcaster = true) =>
  events.reduce((state, event) => apply(state, event, useUpcaster), start);

/** Snapshots: the state folded up to a version, kept to skip replaying from the start. */
export class SnapshotStore {
  private readonly byStream = new Map<string, Account[]>();

  save(stream: string, state: Account): void {
    this.byStream.set(stream, [...(this.byStream.get(stream) ?? []), state]);
  }

  latest(stream: string): Account | undefined {
    return this.byStream.get(stream)?.at(-1);
  }
}

/** Loads an account: the latest snapshot, if any, then the events after it. */
export function load(
  store: MemoryEventStore,
  stream: string,
  snapshots?: SnapshotStore,
): { readonly state: Account; readonly eventsRead: number } {
  const start = snapshots?.latest(stream) ?? EMPTY;
  const events = store.read(stream, start.version);
  return { state: replay(events, start), eventsRead: events.length };
}

/** State as of a time: replay only the events recorded at or before it (temporal query). */
export const stateAt = (store: MemoryEventStore, stream: string, asOf: number): Account =>
  replay(store.read(stream, 0, asOf));

export class InsufficientFundsError extends Error {
  constructor(
    readonly balance: number,
    readonly amount: number,
  ) {
    super(`insufficient funds: balance ${balance}, withdrawal ${amount}`);
    this.name = "InsufficientFundsError";
  }
}

/**
 * A command handler: decide on `loaded` (the state the caller read), then append with the
 * version it was read at. A writer that read an older version gets WrongExpectedVersionError.
 */
export function withdraw(
  store: MemoryEventStore,
  stream: string,
  loaded: Account,
  amount: number,
  recordedAt?: number,
): number {
  if (loaded.balance < amount) throw new InsufficientFundsError(loaded.balance, amount);
  return store.append(
    stream,
    loaded.version,
    [{ type: "Withdrawn", schemaVersion: 2, data: { money: { amount, currency: "KRW" } } }],
    recordedAt,
  );
}
