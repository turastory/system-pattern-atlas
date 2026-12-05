/**
 * Leader election on a shared lease record, the way client-go's leaderelection uses a Kubernetes
 * Lease:
 * - The record names the holder and a renew time. Writes are compare-and-swap on a version, so
 *   two candidates cannot both take an empty or stale slot.
 * - A candidate never compares clocks with the holder. It notes on its own clock when it last saw
 *   the record change, and takes over only after leaseDurationMs without a change.
 * - The leader stops leading when it has not renewed for renewDeadlineMs. That is shorter than
 *   leaseDurationMs, so a leader cut off from the store gives up before anyone can replace it.
 * - A leader that is stopped (GC pause, SIGSTOP) cannot check anything while stopped; the store
 *   it writes to still has to reject it (fencing).
 */

export interface LeaseRecord {
  readonly holder: string;
  /** Holder's clock when it last renewed; only compared for change, never with another clock. */
  readonly renewTime: number;
  readonly leaseDurationMs: number;
  readonly transitions: number;
}

/** A store with compare-and-swap on a version, like a Kubernetes Lease's resourceVersion. */
export interface LeaseStore {
  get(): { readonly record: LeaseRecord; readonly version: number } | undefined;
  /** Writes when the stored version still equals `version` (undefined: no record yet). */
  put(record: LeaseRecord, version: number | undefined): boolean;
}

export interface ElectionTiming {
  readonly leaseDurationMs: number;
  readonly renewDeadlineMs: number;
  readonly retryPeriodMs: number;
}

/** kube-controller-manager's defaults: --leader-elect-lease-duration 15s, renew-deadline 10s, retry-period 2s. */
export const KUBE_DEFAULTS: ElectionTiming = {
  leaseDurationMs: 15_000,
  renewDeadlineMs: 10_000,
  retryPeriodMs: 2_000,
};

export function checkTiming(timing: ElectionTiming): void {
  if (!(timing.retryPeriodMs > 0)) throw new RangeError("retryPeriodMs must be > 0");
  if (!(timing.renewDeadlineMs > timing.retryPeriodMs))
    throw new RangeError("renewDeadlineMs must be greater than retryPeriodMs");
  if (!(timing.leaseDurationMs > timing.renewDeadlineMs))
    throw new RangeError("leaseDurationMs must be greater than renewDeadlineMs");
}

export class Elector {
  #observed: LeaseRecord | undefined;
  #observedAt = Number.NEGATIVE_INFINITY;
  #lastRenewAt = Number.NEGATIVE_INFINITY;
  #leading = false;

  constructor(
    private readonly id: string,
    private readonly store: LeaseStore,
    private readonly timing: ElectionTiming = KUBE_DEFAULTS,
  ) {
    checkTiming(timing);
  }

  /**
   * One try, called every retryPeriodMs with the candidate's monotonic clock. Returns whether
   * this candidate leads after the try.
   */
  tryAcquireOrRenew(now: number): boolean {
    const current = this.store.get();
    if (current && !sameRecord(current.record, this.#observed)) {
      this.#observed = current.record;
      this.#observedAt = now;
    }
    // An empty holder is a released slot: free at once.
    const heldByOther =
      current !== undefined && current.record.holder !== "" && current.record.holder !== this.id;
    if (heldByOther && now < this.#observedAt + current.record.leaseDurationMs) {
      this.#leading = false;
      return false;
    }
    const record: LeaseRecord = {
      holder: this.id,
      renewTime: now,
      leaseDurationMs: this.timing.leaseDurationMs,
      transitions: current
        ? current.record.transitions + (current.record.holder === this.id ? 0 : 1)
        : 0,
    };
    if (this.store.put(record, current?.version)) {
      this.#observed = record;
      this.#observedAt = now;
      this.#lastRenewAt = now;
      this.#leading = true;
      return true;
    }
    return this.isLeader(now);
  }

  /** Leads only while the last successful renewal is within renewDeadlineMs. */
  isLeader(now: number): boolean {
    if (this.#leading && now - this.#lastRenewAt >= this.timing.renewDeadlineMs)
      this.#leading = false;
    return this.#leading;
  }

  /** Gives the slot up at once so a candidate can take it on its next try (ReleaseOnCancel). */
  release(now: number): void {
    const current = this.store.get();
    if (!this.isLeader(now) || current?.record.holder !== this.id) return;
    this.store.put({ ...current.record, holder: "", leaseDurationMs: 1 }, current.version);
    this.#leading = false;
  }
}

function sameRecord(a: LeaseRecord, b: LeaseRecord | undefined): boolean {
  return (
    b !== undefined &&
    a.holder === b.holder &&
    a.renewTime === b.renewTime &&
    a.transitions === b.transitions
  );
}

/** In-memory store for tests and examples. */
export class MemoryLeaseStore implements LeaseStore {
  #record: LeaseRecord | undefined;
  #version = 0;

  get() {
    return this.#record ? { record: this.#record, version: this.#version } : undefined;
  }

  put(record: LeaseRecord, version: number | undefined): boolean {
    const expected = this.#record ? this.#version : undefined;
    if (version !== expected) return false;
    this.#record = record;
    this.#version += 1;
    return true;
  }
}
