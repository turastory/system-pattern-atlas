import { createHash } from "node:crypto";

/**
 * A minimal versioned migration runner, the way Flyway, Rails and golang-migrate work.
 *
 * - Each file is named `V<version>__<name>.sql` and runs once, in version order.
 * - A ledger table (`schema_migrations`) records the version, name and a SHA-256 checksum of
 *   every applied file. `plan` refuses to run when an applied file was edited (checksum
 *   mismatch), when an applied file is gone, or when a new file has a version below one that
 *   already ran.
 * - `migrate` wraps each file and its ledger row in one transaction. On PostgreSQL a failure
 *   rolls the whole file back, DDL included. On MySQL every DDL statement commits implicitly,
 *   so the statements before the failing one stay applied while the ledger row is missing: the
 *   next run starts that file again from its first statement.
 *
 * `Db` is the small part of a driver this code uses; the recorded runs pass pg and mysql2.
 */
export type Dialect = "postgres" | "mysql";

export interface Db {
  readonly dialect: Dialect;
  query(sql: string, params?: readonly unknown[]): Promise<readonly Record<string, unknown>[]>;
}

export interface MigrationFile {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
}

export interface AppliedMigration {
  readonly version: number;
  readonly name: string;
  readonly checksum: string;
}

export interface Plan {
  readonly pending: readonly MigrationFile[];
  readonly problems: readonly string[];
}

export const LEDGER_DDL = `CREATE TABLE IF NOT EXISTS schema_migrations (
  version bigint PRIMARY KEY,
  name varchar(200) NOT NULL,
  checksum char(64) NOT NULL,
  applied_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

/** `V3__add_plan.sql` becomes version 3, name add_plan. */
export function parseFileName(fileName: string): { version: number; name: string } {
  const match = /^V(\d+)__(\w+)\.sql$/.exec(fileName);
  if (!match) throw new Error(`migration file must be V<version>__<name>.sql, got ${fileName}`);
  return { version: Number(match[1]), name: match[2]! };
}

export function checksum(sql: string): string {
  return createHash("sha256").update(sql).digest("hex");
}

/** The statements of a file: split at a semicolon that ends a line, comments dropped. */
export function statements(sql: string): string[] {
  return sql
    .replace(/^\s*--.*$/gm, "")
    .split(/;\s*$/m)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Which files still have to run, or why none may run. */
export function plan(files: readonly MigrationFile[], applied: readonly AppliedMigration[]): Plan {
  const problems: string[] = [];
  const sorted = [...files].sort((a, b) => a.version - b.version);
  for (let i = 1; i < sorted.length; i++)
    if (sorted[i]!.version === sorted[i - 1]!.version)
      problems.push(`duplicate version V${sorted[i]!.version}`);
  const byVersion = new Map(sorted.map((file) => [file.version, file]));
  for (const row of applied) {
    const file = byVersion.get(row.version);
    if (!file) problems.push(`applied V${row.version} is missing`);
    else if (checksum(file.sql) !== row.checksum)
      problems.push(`checksum mismatch V${row.version}`);
  }
  const done = new Set(applied.map((row) => row.version));
  const latest = Math.max(0, ...done);
  const pending = sorted.filter((file) => !done.has(file.version));
  for (const file of pending)
    if (file.version < latest) problems.push(`V${file.version} is older than applied V${latest}`);
  return { pending: problems.length ? [] : pending, problems };
}

export interface MigrateResult {
  readonly applied: readonly number[];
  readonly failed?: {
    readonly version: number;
    readonly statement: number;
    readonly error: string;
  };
}

const placeholders = (db: Db, n: number) =>
  Array.from({ length: n }, (_, i) => (db.dialect === "postgres" ? `$${i + 1}` : "?")).join(", ");

export async function appliedMigrations(db: Db): Promise<AppliedMigration[]> {
  await db.query(LEDGER_DDL);
  const rows = await db.query(
    "SELECT version, name, checksum FROM schema_migrations ORDER BY version",
  );
  return rows.map((row) => ({
    version: Number(row.version),
    name: String(row.name),
    checksum: String(row.checksum),
  }));
}

/** Runs every pending file, each in its own transaction with its ledger row, and stops at the first failure. */
export async function migrate(db: Db, files: readonly MigrationFile[]): Promise<MigrateResult> {
  const { pending, problems } = plan(files, await appliedMigrations(db));
  if (problems.length) throw new Error(`refusing to migrate: ${problems.join("; ")}`);
  const applied: number[] = [];
  for (const file of pending) {
    const parts = statements(file.sql);
    let index = 0;
    await db.query(db.dialect === "postgres" ? "BEGIN" : "START TRANSACTION");
    try {
      for (; index < parts.length; index++) await db.query(parts[index]!);
      await db.query(
        `INSERT INTO schema_migrations (version, name, checksum) VALUES (${placeholders(db, 3)})`,
        [file.version, file.name, checksum(file.sql)],
      );
      await db.query("COMMIT");
      applied.push(file.version);
    } catch (error) {
      await db.query("ROLLBACK");
      return {
        applied,
        failed: { version: file.version, statement: index + 1, error: (error as Error).message },
      };
    }
  }
  return { applied };
}
