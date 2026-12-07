/*
 * Template method without a base class: `runImport` is the skeleton (open, parse, validate,
 * save, report) and fixes the order of the steps. A job supplies only what varies, as an
 * `ImportSteps` object: how to parse, what is valid, and an optional `onSaved` hook. The source
 * is closed in one `finally`, so a fix there reaches every job.
 */

export interface Source {
  readonly name: string;
  open(): string;
  close(): void;
}

export type Row = Readonly<Record<string, string | number>>;

export interface Table {
  insertMany(table: string, rows: readonly Row[]): void;
}

export interface Report {
  readonly source: string;
  readonly imported: number;
  readonly skipped: number;
}

/** What a job must supply (parse, validate) and may supply (the onSaved hook). */
export interface ImportSteps<R extends Row> {
  readonly table: string;
  parse(text: string): R[];
  validate(row: R): boolean;
  /** Hook: called once per saved row. Does nothing when left out. */
  onSaved?(row: R): void;
}

/** The skeleton. Jobs never call the steps themselves; runImport calls them in this order. */
export function runImport<R extends Row>(steps: ImportSteps<R>, source: Source, db: Table): Report {
  try {
    const rows = steps.parse(source.open());
    const valid = rows.filter((row) => steps.validate(row));
    db.insertMany(steps.table, valid);
    for (const row of valid) steps.onSaved?.(row);
    return { source: source.name, imported: valid.length, skipped: rows.length - valid.length };
  } finally {
    source.close();
  }
}

/* ---------- Two jobs: only the parts that differ ---------- */

export type User = { readonly email: string; readonly name: string };

export const usersCsv: ImportSteps<User> = {
  table: "users",
  parse: (text) =>
    text
      .trim()
      .split("\n")
      .slice(1)
      .map((line) => {
        const [email, name] = line.split(",");
        if (email === undefined || name === undefined) throw new Error(`bad line: ${line}`);
        return { email: email.trim().toLowerCase(), name: name.trim() };
      }),
  validate: (row) => row.email.includes("@"),
};

export type Product = { readonly sku: string; readonly price: number };

export const productsTsv: ImportSteps<Product> = {
  table: "products",
  parse: (text) =>
    text
      .trim()
      .split("\n")
      .map((line) => {
        const [sku, price] = line.split("\t");
        if (sku === undefined || price === undefined) throw new Error(`bad line: ${line}`);
        return { sku: sku.trim(), price: Number(price) };
      }),
  validate: (row) => /^[A-Z]{3}-\d+$/.test(row.sku),
};

/** The same job with the hook filled in: one audit entry per saved row. */
export function audited<R extends Row>(
  steps: ImportSteps<R>,
  audit: { count: number },
): ImportSteps<R> {
  return {
    ...steps,
    onSaved: (row) => {
      steps.onSaved?.(row);
      audit.count++;
    },
  };
}
