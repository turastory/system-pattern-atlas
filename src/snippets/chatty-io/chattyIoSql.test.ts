import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { describe, expect, it } from "vitest";

// Vitest runs from site/. node:sqlite is the SQLite library built into Node.js.
const sql = readFileSync(resolve(process.cwd(), "src/snippets/chatty-io/chatty-io.sql"), "utf8");
const [schema, ...named] = sql.split(/^-- name: /m);
const queries = Object.fromEntries(
  named.map((part) => {
    const [name, ...lines] = part.split("\n");
    return [name!.trim(), lines.join("\n").trim()];
  }),
);

const USERS = 10_000;

function openUsers(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  db.exec(schema!);
  const insert = db.prepare("INSERT INTO users (id, name, email) VALUES (?, ?, ?)");
  db.exec("BEGIN");
  for (let id = 1; id <= USERS; id += 1) insert.run(id, `user ${id}`, `u${id}@example.com`);
  db.exec("COMMIT");
  return db;
}

/** The ids a page asks for: n ids spread over the table. */
const pageIds = (n: number) => Array.from({ length: n }, (_, i) => 1 + ((i * 97) % USERS));

const oneByOne = (db: DatabaseSync, ids: readonly number[]) => {
  const statement = db.prepare(queries.by_id!);
  return ids.map((id) => statement.get(id)!);
};
const together = (db: DatabaseSync, ids: readonly number[]) =>
  db.prepare(queries.by_ids!).all(JSON.stringify(ids));

describe("chatty-io chatty-io.sql on SQLite", () => {
  const db = openUsers();

  it("defines the two queries", () => {
    expect(Object.keys(queries)).toEqual(["by_id", "by_ids"]);
  });

  it("returns the same users either way", () => {
    const ids = pageIds(100);
    const sorted = [...oneByOne(db, ids)].sort((a, b) => Number(a.id) - Number(b.id));
    expect(together(db, ids)).toEqual(sorted);
    expect(sorted).toHaveLength(100);
  });

  it("looks every id up by primary key in both", () => {
    const plan = (query: string, arg: unknown) =>
      db
        .prepare(`EXPLAIN QUERY PLAN ${query}`)
        .all(arg as string)
        .map((row) => String(row.detail));
    expect(plan(queries.by_id!, 1)).toEqual(["SEARCH users USING INTEGER PRIMARY KEY (rowid=?)"]);
    expect(plan(queries.by_ids!, "[1]")[0]).toBe(
      "SEARCH users USING INTEGER PRIMARY KEY (rowid=?)",
    );
  });

  it.runIf(process.env.CI_RECORD)(
    "records statements and times for 100 and 1,000 ids",
    () => {
      const version = db.prepare("SELECT sqlite_version() AS v").get()!.v;
      console.log(`RECORD sqlite\t${String(version)}`);
      console.log(`RECORD sql_rows\tusers=${USERS}`);
      for (const n of [100, 1000]) {
        const ids = pageIds(n);
        for (const [name, run, statements] of [
          ["one_by_one", oneByOne, n],
          ["together", together, 1],
        ] as const) {
          const samples: number[] = [];
          for (let rep = 0; rep < 5; rep += 1) {
            const start = performance.now();
            for (let i = 0; i < 20; i += 1) run(db, ids);
            samples.push((performance.now() - start) / 20);
          }
          samples.sort((x, y) => x - y);
          console.log(
            `RECORD sql_${name}_n${n}\tstatements=${statements} median_ms=${samples[2]!.toFixed(4)} samples_ms=${samples.map((s) => s.toFixed(4)).join(",")}`,
          );
        }
      }
    },
    60_000,
  );
});
