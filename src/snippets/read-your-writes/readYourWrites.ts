/**
 * Read your writes over PostgreSQL streaming replicas with a WAL position token.
 *
 * After a user's write commits on the primary, remember the primary's WAL position in that user's
 * session. Before reading for the user on a replica, check that the replica has replayed WAL up to
 * that position; if it hasn't within a short wait, read on the primary instead. Users without a
 * token read on the replica straight away.
 *
 * PostgreSQL 17: pg_current_wal_lsn() returns the primary's WAL write location and
 * pg_last_wal_replay_lsn() the last location a standby replayed (NULL on a server that never
 * ran recovery). https://www.postgresql.org/docs/17/functions-admin.html
 *
 * research/verify/read-your-writes/run.mjs runs this file against postgres:17 (a primary and a
 * replica with recovery_min_apply_delay) for the recorded lsn-wait and lsn-fallback cases.
 */

/** The part of a node-postgres Client or Pool this file uses. */
export interface Db {
  query(
    text: string,
    values?: readonly unknown[],
  ): Promise<{ readonly rows: readonly Record<string, unknown>[] }>;
}

/** Run on the primary, on the connection that just committed. */
export const TOKEN_SQL = "SELECT pg_current_wal_lsn()::text AS token";
/** Run on a replica: has it replayed WAL up to the token? */
export const CAUGHT_UP_SQL = "SELECT pg_last_wal_replay_lsn() >= $1::pg_lsn AS caught_up";

/** Per-user state, kept wherever the user's session lives (a cookie, a server-side session). */
export interface Session {
  token?: string;
}

/** Call right after COMMIT returned, on the same primary connection. */
export async function rememberWrite(primary: Db, session: Session): Promise<string> {
  const { rows } = await primary.query(TOKEN_SQL);
  const token = String(rows[0]?.token);
  session.token = token;
  return token;
}

export interface RouteOptions {
  /** How long to wait for the replica before reading on the primary. */
  readonly timeoutMs: number;
  /** Time between two CAUGHT_UP_SQL checks. */
  readonly pollMs: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly now?: () => number;
}

export interface Route {
  readonly node: "replica" | "primary";
  /** Time spent checking the replica before the read could go ahead. */
  readonly waitedMs: number;
  /** CAUGHT_UP_SQL queries sent. */
  readonly checks: number;
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Decides where the user's next read goes. */
export async function routeRead(
  replica: Db,
  session: Session,
  options: RouteOptions,
): Promise<Route> {
  const sleep = options.sleep ?? pause;
  const now = options.now ?? (() => performance.now());
  if (session.token === undefined) return { node: "replica", waitedMs: 0, checks: 0 };
  const start = now();
  let checks = 0;
  for (;;) {
    checks += 1;
    const { rows } = await replica.query(CAUGHT_UP_SQL, [session.token]);
    if (rows[0]?.caught_up === true) return { node: "replica", waitedMs: now() - start, checks };
    if (now() - start + options.pollMs > options.timeoutMs)
      return { node: "primary", waitedMs: now() - start, checks };
    await sleep(options.pollMs);
  }
}

/** Runs one of the user's reads where routeRead sends it. */
export async function readOwn(
  primary: Db,
  replica: Db,
  session: Session,
  text: string,
  values: readonly unknown[],
  options: RouteOptions,
): Promise<{ readonly route: Route; readonly rows: readonly Record<string, unknown>[] }> {
  const route = await routeRead(replica, session, options);
  const { rows } = await (route.node === "replica" ? replica : primary).query(text, values);
  return { route, rows };
}
