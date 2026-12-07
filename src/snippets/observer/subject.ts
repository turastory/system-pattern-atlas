/*
 * A subject that notifies whoever subscribed, without importing any of them. subscribe returns the
 * function that removes the listener, and an AbortSignal can remove it too, so a component that
 * goes away can't leave its listener behind. notify calls listeners synchronously in subscription
 * order, like Node's EventEmitter, but a listener that throws doesn't stop the rest: the error is
 * returned to the caller instead.
 */

export type Listener<T> = (event: T) => void;

export interface NotifyResult {
  readonly delivered: number;
  readonly errors: readonly unknown[];
}

export class Subject<T> {
  readonly #listeners = new Set<Listener<T>>();

  /** Listeners currently subscribed. A count that only grows is the sign of a forgotten unsubscribe. */
  get size(): number {
    return this.#listeners.size;
  }

  subscribe(listener: Listener<T>, options: { signal?: AbortSignal } = {}): () => void {
    const { signal } = options;
    if (signal?.aborted) return () => {};
    this.#listeners.add(listener);
    const unsubscribe = () => {
      this.#listeners.delete(listener);
      signal?.removeEventListener("abort", unsubscribe);
    };
    signal?.addEventListener("abort", unsubscribe, { once: true });
    return unsubscribe;
  }

  notify(event: T): NotifyResult {
    let delivered = 0;
    const errors: unknown[] = [];
    // Copy first: a listener may unsubscribe itself while we iterate.
    for (const listener of [...this.#listeners]) {
      try {
        listener(event);
        delivered += 1;
      } catch (error) {
        errors.push(error);
      }
    }
    return { delivered, errors };
  }
}
