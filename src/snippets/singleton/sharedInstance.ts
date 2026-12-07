/**
 * Two ways to share one instance in TypeScript. A module-level instance is a singleton per module
 * instance: one per process in Node, and one per test file when the test runner isolates files.
 * Passing the instance in keeps the dependency in the signature, so each test builds its own.
 */

export interface FlagStore {
  enable(name: string): void;
  enabled(name: string): boolean;
}

export function createFlagStore(): FlagStore {
  const on = new Set<string>();
  return { enable: (name) => void on.add(name), enabled: (name) => on.has(name) };
}

let defaultStore: FlagStore | undefined;

/** The module-level singleton: every caller in the process shares it, tests included. */
export function defaultFlagStore(): FlagStore {
  defaultStore ??= createFlagStore();
  return defaultStore;
}

/** Reads the hidden singleton; nothing in the signature says so. */
export function checkoutFlowFromGlobal(): "new" | "classic" {
  return defaultFlagStore().enabled("new-checkout") ? "new" : "classic";
}

/** Takes the store it reads; main passes the shared one, a test passes a fresh one. */
export function checkoutFlow(flags: FlagStore): "new" | "classic" {
  return flags.enabled("new-checkout") ? "new" : "classic";
}

/**
 * Lazy creation of something async (a DB pool, a connected client). JavaScript runs one callback
 * at a time, but two callers can both find nothing cached while the first `await` is pending.
 * Caching the promise, not the result, makes every caller wait on the same creation.
 */
export function sharedOnce<T>(create: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  return () => (pending ??= create());
}

/** The broken version: caches the result after the await, so concurrent first calls each create. */
export function sharedAfterAwait<T>(create: () => Promise<T>): () => Promise<T> {
  let value: T | undefined;
  return async () => {
    if (value === undefined) value = await create();
    return value;
  };
}
