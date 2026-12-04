/**
 * Checks from EXPLAIN output whether a query is answered from an index alone, so a test or a CI
 * job can catch a change that stops a hot query being covered (a new column in the SELECT list,
 * a dropped index, a table whose pages stopped being all-visible).
 *
 * - PostgreSQL: run EXPLAIN (ANALYZE) and pass the plan text. An Index Only Scan still visits the
 *   heap for rows on pages the visibility map doesn't mark all-visible; ANALYZE reports them as
 *   "Heap Fetches".
 * - MySQL: run EXPLAIN (traditional format) and pass the row for the table. "Using index" in
 *   Extra means the columns came from the index tree alone. "Using index condition" does not: it
 *   filters with the index, then reads the rows.
 */

export interface CoveringCheck {
  /** The plan reads the index alone. */
  readonly isCovered: boolean;
  /** PostgreSQL only: heap visits the Index Only Scan still made, or null when not reported. */
  readonly heapFetches: number | null;
  readonly reason: string;
}

/** PostgreSQL EXPLAIN (ANALYZE) text, one plan line per line or joined with " | ". */
export function checkPostgresPlan(plan: string): CoveringCheck {
  if (!/\bIndex Only Scan\b/.test(plan)) {
    return { isCovered: false, heapFetches: null, reason: "no Index Only Scan in the plan" };
  }
  const fetches = [...plan.matchAll(/Heap Fetches: (\d+)/g)].map((match) => Number(match[1]));
  if (fetches.length === 0) {
    return {
      isCovered: true,
      heapFetches: null,
      reason: "Index Only Scan (run EXPLAIN ANALYZE for Heap Fetches)",
    };
  }
  const heapFetches = fetches.reduce((sum, value) => sum + value, 0);
  return heapFetches === 0
    ? { isCovered: true, heapFetches, reason: "Index Only Scan with Heap Fetches: 0" }
    : {
        isCovered: false,
        heapFetches,
        reason: `Index Only Scan visited the heap ${heapFetches} times: pages not all-visible, VACUUM is behind`,
      };
}

export interface MysqlExplainRow {
  readonly key: string | null;
  readonly Extra: string | null;
}

/** One row of MySQL's traditional EXPLAIN output. */
export function checkMysqlExplain(row: MysqlExplainRow): CoveringCheck {
  if (!row.key) return { isCovered: false, heapFetches: null, reason: "no index used" };
  const notes = (row.Extra ?? "").split(";").map((note) => note.trim());
  // "Using index for group-by" and "Using index for skip scan" read the index alone too.
  const isCovered = notes.some(
    (note) => note === "Using index" || note.startsWith("Using index for "),
  );
  return isCovered
    ? { isCovered, heapFetches: null, reason: `Using index (${row.key})` }
    : { isCovered, heapFetches: null, reason: `${row.key} needs a row lookup for other columns` };
}
