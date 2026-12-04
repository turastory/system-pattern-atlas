/**
 * Monotonic reads over PostgreSQL streaming replicas: a reader never sees an older state than one
 * it already saw, even when it moves to another replica.
 *
 * The reader keeps a floor: the highest WAL replay position of any replica it has read from.
 * Before reading on a replica it checks that the replica has replayed at least that far, waiting a
 * little if not, and otherwise moves on to the next replica. Replicas are tried in the reader's
 * preferred order (its sticky replica first).
 *
 * PostgreSQL 17: pg_last_wal_replay_lsn() returns the last WAL location a standby replayed, and it
 * only increases while recovery is in progress. https://www.postgresql.org/docs/17/functions-admin.html
 * WAL positions print as two hexadecimal numbers, "16/B374D848". https://www.postgresql.org/docs/17/datatype-pg-lsn.html
 *
 * research/verify/monotonic-reads/run.mjs runs this file against postgres:17 (a primary and two
 * replicas, one with recovery_min_apply_delay) for the recorded lsn-floor case.
 */

/** The part of a node-postgres Client or Pool this file uses. */
export interface Db {
  query(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ readonly rows: readonly Record<string, unknown>[] }>;
}

export interface NamedReplica {
  readonly name: string;
  readonly db: Db;
}

/** Run on a replica, after the read: the position is at least that of the data the read saw. */
export const REPLAY_SQL = "SELECT pg_last_wal_replay_lsn()::text AS lsn";

/** "16/B374D848" as one number, so two positions compare. */
export function parseLsn(lsn: string): bigint {
  const match = /^([0-9A-Fa-f]{1,8})\/([0-9A-Fa-f]{1,8})$/.exec(lsn);
  if (!match) throw new Error(`not a WAL position: ${lsn}`);
  return (BigInt(`0x${match[1]}`) << 32n) | BigInt(`0x${match[2]}`);
}

export const lsnAtLeast = (lsn: string, floor: string): boolean => parseLsn(lsn) >= parseLsn(floor);

export interface ReaderOptions {
  /** How long to wait on one replica that is behind the floor before trying the next. */
  readonly waitMs: number;
  /** Time between two REPLAY_SQL checks while waiting. */
  readonly pollMs: number;
  readonly sleep?: (ms: number) => Promise<void>;
}

export interface ReadResult {
  readonly replica: string;
  readonly rows: readonly Record<string, unknown>[];
  /** REPLAY_SQL checks that found the replica behind the floor. */
  readonly behind: number;
  /** Replicas skipped because they failed or stayed behind. */
  readonly skipped: readonly string[];
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** One reader (one user, one session). Keep it with the session, not per request. */
export class MonotonicReader {
  /** The highest replay position this reader has read at. */
  floor: string | null = null;
  readonly #replicas: readonly NamedReplica[];
  readonly #options: ReaderOptions;

  constructor(replicas: readonly NamedReplica[], options: ReaderOptions) {
    this.#replicas = replicas;
    this.#options = options;
  }

  async read(text: string, values: readonly unknown[] = []): Promise<ReadResult> {
    const sleep = this.#options.sleep ?? pause;
    const skipped: string[] = [];
    let behind = 0;
    for (const replica of this.#replicas) {
      try {
        if (
          this.floor !== null &&
          !(await this.#reaches(replica.db, this.floor, sleep, () => (behind += 1)))
        ) {
          skipped.push(replica.name);
          continue;
        }
        const { rows } = await replica.db.query(text, values);
        const position = await this.#position(replica.db);
        if (this.floor === null || lsnAtLeast(position, this.floor)) this.floor = position;
        return { replica: replica.name, rows, behind, skipped };
      } catch (error) {
        if (!isConnectionError(error)) throw error;
        skipped.push(replica.name);
      }
    }
    throw new Error(`no replica has reached ${this.floor ?? "any position"}`);
  }

  async #position(db: Db): Promise<string> {
    const { rows } = await db.query(REPLAY_SQL);
    return String(rows[0]?.lsn);
  }

  async #reaches(
    db: Db,
    floor: string,
    sleep: (ms: number) => Promise<void>,
    onBehind: () => void,
  ): Promise<boolean> {
    for (let waited = 0; ; waited += this.#options.pollMs) {
      if (lsnAtLeast(await this.#position(db), floor)) return true;
      onBehind();
      if (waited + this.#options.pollMs > this.#options.waitMs) return false;
      await sleep(this.#options.pollMs);
    }
  }
}

/** Errors that mean the replica is gone, so the next one may answer. */
function isConnectionError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string" && /^(08|57P0)/.test(code)) return true;
  const message = error instanceof Error ? error.message : "";
  return /ECONNREFUSED|ECONNRESET|Connection terminated|not queryable/.test(message);
}
