import type {
  IdempotencyOptions,
  IdempotencyRecord,
  IdempotencyStore,
  StoredResponse,
} from "@/snippets/idempotency-key/idempotencyKey";

/**
 * In-memory IdempotencyStore for tests. Each method follows the statement of the same name in
 * idempotency_keys.sql, with `clock()` standing in for now().
 */
export class MemoryIdempotencyStore implements IdempotencyStore {
  readonly rows = new Map<string, IdempotencyRecord>();

  constructor(private readonly clock: () => number) {}

  private id(scope: string, key: string): string {
    return `${scope}\u0000${key}`;
  }

  async insert(scope: string, key: string, fingerprint: string): Promise<boolean> {
    const id = this.id(scope, key);
    if (this.rows.has(id)) return false;
    const now = this.clock();
    this.rows.set(id, { fingerprint, createdAt: now, lockedAt: now, response: null });
    return true;
  }

  async get(scope: string, key: string): Promise<IdempotencyRecord | undefined> {
    return this.rows.get(this.id(scope, key));
  }

  async takeOver(
    scope: string,
    key: string,
    fingerprint: string,
    { retentionMs, lockTimeoutMs }: IdempotencyOptions,
  ): Promise<boolean> {
    const id = this.id(scope, key);
    const row = this.rows.get(id);
    const now = this.clock();
    if (!row) return false;
    const expired = row.createdAt <= now - retentionMs;
    const stale =
      row.fingerprint === fingerprint &&
      row.response === null &&
      row.lockedAt !== null &&
      row.lockedAt <= now - lockTimeoutMs;
    if (!expired && !stale) return false;
    this.rows.set(id, { fingerprint, createdAt: now, lockedAt: now, response: null });
    return true;
  }

  async complete(scope: string, key: string, response: StoredResponse): Promise<void> {
    const id = this.id(scope, key);
    const row = this.rows.get(id);
    if (row) this.rows.set(id, { ...row, lockedAt: null, response });
  }

  async release(scope: string, key: string): Promise<void> {
    const id = this.id(scope, key);
    if (this.rows.get(id)?.response === null) this.rows.delete(id);
  }
}
