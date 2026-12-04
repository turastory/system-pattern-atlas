import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/metadata-lock/find-blockers.sql?raw";

/**
 * The tables and views the file reads, as documented for MySQL 8.4 (read 2026-12-04):
 * - performance_schema.metadata_locks (OWNER_THREAD_ID, OBJECT_TYPE, OBJECT_SCHEMA,
 *   OBJECT_NAME, LOCK_TYPE, LOCK_DURATION, LOCK_STATUS)
 *   https://dev.mysql.com/doc/refman/8.4/en/performance-schema-metadata-locks-table.html
 * - performance_schema.threads (THREAD_ID, PROCESSLIST_ID, PROCESSLIST_INFO)
 * - information_schema.INNODB_TRX (trx_mysql_thread_id, trx_started, trx_state, trx_query)
 * - sys.schema_table_lock_waits
 *   https://dev.mysql.com/doc/refman/8.4/en/sys-schema-table-lock-waits.html
 * The statements themselves ran on mysql:8.4.13 while an ALTER waited
 * (research/verify/metadata-lock/verify-snippets.sh, copied to evidence/).
 */
const SOURCES = [
  "performance_schema.metadata_locks",
  "performance_schema.threads",
  "information_schema.INNODB_TRX",
  "sys.schema_table_lock_waits",
];

const statements = sql
  .split(";")
  .map((part) => part.replace(/^\s*--.*$/gm, "").trim())
  .filter(Boolean);

describe("find-blockers.sql", () => {
  it("only reads", () => {
    expect(statements).toHaveLength(3);
    for (const statement of statements) expect(statement).toMatch(/^SELECT\b/);
    for (const statement of statements)
      expect(statement).not.toMatch(/\b(INSERT|UPDATE|DELETE|ALTER|DROP|KILL)\b/);
  });

  it("reads only the documented tables and views", () => {
    const named = [...sql.matchAll(/\b(?:FROM|JOIN)\s+([\w.]+)/g)].map((match) => match[1]);
    expect(new Set(named)).toEqual(new Set(SOURCES));
  });

  it("ran on MySQL 8.4 and found the open transaction behind the waiting ALTER", () => {
    const log = readFileSync(
      resolve(process.cwd(), "evidence/verify/metadata-lock/verify-snippets.log"),
      "utf8",
    );
    expect(log).toContain("check=find-blockers statements=3");
    expect(log).toContain(
      "check=find-blockers query=1 PROCESSLIST_ID=B LOCK_TYPE=EXCLUSIVE LOCK_DURATION=TRANSACTION LOCK_STATUS=PENDING",
    );
    expect(log).toContain("check=find-blockers query=2 trx_mysql_thread_id=A");
    expect(log).toContain("waiting_pid=B waiting_lock_type=EXCLUSIVE");
    expect(log).not.toMatch(/result=fail/);
  });
});
