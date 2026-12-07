/*
 * One small, checkable shape per SOLID principle. These are design heuristics: each shape pays
 * for itself only when the change it prepares for actually happens.
 */

/* ---------- S: one reason to change per module ---------- */

export type Employee = { readonly name: string; readonly gross: number };

/** Payroll's rule. A change to the withholding rate edits only this function's module. */
export const netPay = (e: Employee): number => e.gross - Math.floor((e.gross * 3) / 100);

/** Finance's format. A change to the CSV layout edits only this function's module. */
export const payrollCsv = (staff: readonly Employee[], net: (e: Employee) => number): string =>
  ["name,gross,net", ...staff.map((e) => `${e.name},${e.gross},${net(e)}`)].join("\n") + "\n";

/* ---------- O: add a format without editing the existing ones ---------- */

export type Exporter = (rows: readonly Employee[]) => string;

const exporters = new Map<string, Exporter>();

export function registerExporter(format: string, exporter: Exporter): void {
  exporters.set(format, exporter);
}

export function exportAs(format: string, rows: readonly Employee[]): string {
  const exporter = exporters.get(format);
  if (!exporter) throw new Error(`unknown format ${format}`);
  return exporter(rows);
}

registerExporter("csv", (rows) => payrollCsv(rows, netPay));
registerExporter("json", (rows) => JSON.stringify(rows));

/* ---------- L: a contract every implementation must pass ---------- */

/** Contract: a value put is returned by get until it is overwritten. */
export interface KeyValueStore {
  put(key: string, value: string): void;
  get(key: string): string | undefined;
}

export class MapStore implements KeyValueStore {
  private readonly values = new Map<string, string>();
  put(key: string, value: string): void {
    this.values.set(key, value);
  }
  get(key: string): string | undefined {
    return this.values.get(key);
  }
}

/** Keeps at most `capacity` keys. It type-checks as a KeyValueStore and breaks the contract. */
export class BoundedStore implements KeyValueStore {
  private readonly values = new Map<string, string>();
  private readonly capacity: number;
  constructor(capacity: number) {
    this.capacity = capacity;
  }
  put(key: string, value: string): void {
    if (!this.values.has(key) && this.values.size === this.capacity) {
      const oldest = this.values.keys().next().value;
      if (oldest !== undefined) this.values.delete(oldest);
    }
    this.values.set(key, value);
  }
  get(key: string): string | undefined {
    return this.values.get(key);
  }
}

export const CONTRACT = [
  "get returns what was put",
  "put overwrites",
  "missing key is absent",
  "keeps every key put",
] as const;

/** Runs the shared contract on fresh stores; returns the names of the failed checks. */
export function storeContract(fresh: () => KeyValueStore): string[] {
  const checks: Record<(typeof CONTRACT)[number], () => boolean> = {
    "get returns what was put": () => {
      const s = fresh();
      s.put("a", "1");
      return s.get("a") === "1";
    },
    "put overwrites": () => {
      const s = fresh();
      s.put("a", "1");
      s.put("a", "2");
      return s.get("a") === "2";
    },
    "missing key is absent": () => fresh().get("missing") === undefined,
    "keeps every key put": () => {
      const s = fresh();
      const keys = ["a", "b", "c", "d", "e"];
      keys.forEach((key, i) => s.put(key, String(i)));
      return keys.every((key, i) => s.get(key) === String(i));
    },
  };
  return CONTRACT.filter((name) => !checks[name]());
}

/* ---------- I: each client asks only for the methods it calls ---------- */

export interface Getter {
  get(key: string): Promise<Uint8Array>;
}
export interface Lister {
  list(prefix: string): Promise<string[]>;
}

/** Needs Get and List only, so a test fake implements two methods, not the whole storage API. */
export async function totalBytes(storage: Getter & Lister, prefix: string): Promise<number> {
  let total = 0;
  for (const key of await storage.list(prefix)) total += (await storage.get(key)).length;
  return total;
}

/* ---------- D: the policy owns the abstraction, the detail implements it ---------- */

export type Invoice = {
  readonly id: string;
  readonly email: string;
  readonly due: Date;
  readonly paid: boolean;
};

/** Declared next to the billing policy; an SMTP or queue adapter implements it elsewhere. */
export interface Notifier {
  notify(to: string, subject: string): Promise<void>;
}

export async function sendReminders(
  notifier: Notifier,
  now: Date,
  invoices: readonly Invoice[],
): Promise<number> {
  let sent = 0;
  for (const invoice of invoices) {
    if (invoice.paid || invoice.due >= now) continue;
    await notifier.notify(invoice.email, `Invoice ${invoice.id} is overdue`);
    sent++;
  }
  return sent;
}
