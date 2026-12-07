import { describe, expect, it } from "vitest";

import {
  audited,
  productsTsv,
  runImport,
  usersCsv,
  type Row,
  type Source,
  type Table,
} from "@/snippets/template-method/importJob";

class MemorySource implements Source {
  readonly name: string;
  private readonly text: string;
  closed = 0;
  constructor(name: string, text: string) {
    this.name = name;
    this.text = text;
  }
  open(): string {
    return this.text;
  }
  close(): void {
    this.closed++;
  }
}

class MemoryTable implements Table {
  readonly rows = new Map<string, Row[]>();
  insertMany(table: string, rows: readonly Row[]): void {
    this.rows.set(table, [...(this.rows.get(table) ?? []), ...rows]);
  }
}

const USERS = "email,name\nKim@Example.com,Kim\nlee@example.com,Lee\nnot-an-email,Park\n";
const PRODUCTS = "ABC-1\t1200\nABD-2\t800\nbad\t5\n";

describe("template method as a skeleton function with steps", () => {
  it("runs every job through the same skeleton", () => {
    const db = new MemoryTable();
    expect(runImport(usersCsv, new MemorySource("users.csv", USERS), db)).toEqual({
      source: "users.csv",
      imported: 2,
      skipped: 1,
    });
    expect(runImport(productsTsv, new MemorySource("products.tsv", PRODUCTS), db)).toEqual({
      source: "products.tsv",
      imported: 2,
      skipped: 1,
    });
    expect(db.rows.get("users")?.[0]).toEqual({ email: "kim@example.com", name: "Kim" });
  });

  it("closes the source when a step throws, for every job", () => {
    for (const [steps, bad] of [
      [usersCsv, "email,name\nno-comma-here\n"],
      [productsTsv, "ABC-1\n"],
    ] as const) {
      const source = new MemorySource("bad", bad);
      expect(() => runImport(steps as typeof usersCsv, source, new MemoryTable())).toThrow(
        /bad line/,
      );
      expect(source.closed).toBe(1);
    }
  });

  it("calls the onSaved hook once per saved row", () => {
    const audit = { count: 0 };
    runImport(audited(productsTsv, audit), new MemorySource("p", PRODUCTS), new MemoryTable());
    expect(audit.count).toBe(2);
  });
});
