/**
 * Renaming users.name to users.full_name with expand and contract, on PostgreSQL.
 *
 * A plain RENAME COLUMN breaks every app instance still running the old code. Instead, the
 * schema and the app move in steps, and each step works with the versions that run next to it:
 *
 *   v1  reads name,      writes name              (before)
 *   expand: ADD COLUMN full_name, name becomes nullable
 *   v2  reads name,      writes name and full_name (dual write)
 *   backfill: copy name into full_name in batches, after the last v1 is gone
 *   v3  reads full_name, writes name and full_name (reads migrated; v2 is still a safe rollback)
 *   v4  reads full_name, writes full_name
 *   contract: DROP COLUMN name, after the last v3 is gone
 *
 * `canRun` says whether a version works against a schema, `blockers` whether a schema change
 * may go out while some versions still run. The recorded runs on this page send their app
 * traffic with `sqlFor` and backfill with `backfillBatches` and `BACKFILL_SQL`.
 */
export type Column = "name" | "full_name";
export type VersionId = "v1" | "v2" | "v3" | "v4";
export type Operation = "read" | "update" | "insert";

export interface AppVersion {
  readonly reads: Column;
  readonly writes: readonly Column[];
}

export const VERSIONS: Record<VersionId, AppVersion> = {
  v1: { reads: "name", writes: ["name"] },
  v2: { reads: "name", writes: ["name", "full_name"] },
  v3: { reads: "full_name", writes: ["name", "full_name"] },
  v4: { reads: "full_name", writes: ["full_name"] },
};

export interface Schema {
  readonly columns: readonly Column[];
  /** Columns an INSERT must fill. */
  readonly notNull: readonly Column[];
}

export const SCHEMAS = {
  before: { columns: ["name"], notNull: ["name"] },
  /** The one-step change: RENAME COLUMN name TO full_name. */
  renamed: { columns: ["full_name"], notNull: ["full_name"] },
  expanded: { columns: ["name", "full_name"], notNull: [] },
  contracted: { columns: ["full_name"], notNull: [] },
} as const satisfies Record<string, Schema>;

export const RENAME_SQL = "ALTER TABLE users RENAME COLUMN name TO full_name";
export const EXPAND_SQL = [
  "ALTER TABLE users ADD COLUMN full_name text",
  "ALTER TABLE users ALTER COLUMN name DROP NOT NULL",
] as const;
export const CONTRACT_SQL = ["ALTER TABLE users DROP COLUMN name"] as const;

/** Copies one id range; rows already equal are skipped so a rerun writes nothing. */
export const BACKFILL_SQL =
  "UPDATE users SET full_name = name WHERE id BETWEEN $1 AND $2 AND full_name IS DISTINCT FROM name";

/** The statement and parameters a version sends for one operation. */
export function sqlFor(
  version: VersionId,
  operation: Operation,
  id: number,
  value: string,
): { text: string; values: unknown[] } {
  const { reads, writes } = VERSIONS[version];
  if (operation === "read")
    return { text: `SELECT ${reads} FROM users WHERE id = $1`, values: [id] };
  if (operation === "update")
    return {
      text: `UPDATE users SET ${writes.map((column) => `${column} = $2`).join(", ")} WHERE id = $1`,
      values: [id, value],
    };
  return {
    text: `INSERT INTO users (${writes.join(", ")}, email) VALUES (${writes.map(() => "$1").join(", ")}, $2)`,
    values: [value, `${value}@example.com`],
  };
}

/** Why `version` fails against `schema`, or null when every operation works. */
export function canRun(schema: Schema, version: VersionId): string | null {
  const { reads, writes } = VERSIONS[version];
  for (const column of [reads, ...writes])
    if (!schema.columns.includes(column)) return `${version} uses missing column ${column}`;
  for (const column of schema.notNull)
    if (!writes.includes(column)) return `${version} inserts without ${column}`;
  return null;
}

/** The running versions that would break if `next` went out now. */
export function blockers(next: Schema, running: readonly VersionId[]): string[] {
  return running.map((version) => canRun(next, version)).filter((r): r is string => r !== null);
}

/** Inclusive id ranges of at most `size` ids covering [minId, maxId]. */
export function backfillBatches(minId: number, maxId: number, size: number): [number, number][] {
  if (!Number.isInteger(size) || size < 1) throw new RangeError("size must be a positive integer");
  const batches: [number, number][] = [];
  for (let from = minId; from <= maxId; from += size)
    batches.push([from, Math.min(maxId, from + size - 1)]);
  return batches;
}
