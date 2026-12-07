import { describe, expect, it } from "vitest";

import {
  BoundedStore,
  exportAs,
  MapStore,
  netPay,
  payrollCsv,
  registerExporter,
  sendReminders,
  storeContract,
  totalBytes,
  type Notifier,
} from "@/snippets/solid/solid";

describe("SOLID shapes", () => {
  it("S: the CSV test pins the format, not the withholding rule", () => {
    const kim = { name: "Kim", gross: 1000 };
    expect(netPay(kim)).toBe(970);
    expect(payrollCsv([kim], () => 1)).toBe("name,gross,net\nKim,1000,1\n");
  });

  it("O: a new format is a new registration, the existing ones untouched", () => {
    registerExporter("tsv", (rows) => rows.map((r) => `${r.name}\t${r.gross}`).join("\n"));
    expect(exportAs("tsv", [{ name: "Kim", gross: 1000 }])).toBe("Kim\t1000");
    expect(exportAs("csv", [{ name: "Kim", gross: 1000 }])).toBe("name,gross,net\nKim,1000,970\n");
    expect(() => exportAs("xml", [])).toThrow(/unknown format/);
  });

  it("L: both stores type-check; the shared contract catches the bounded one", () => {
    expect(storeContract(() => new MapStore())).toEqual([]);
    expect(storeContract(() => new BoundedStore(3))).toEqual(["keeps every key put"]);
  });

  it("I: a two-method fake is enough for a client that lists and reads", async () => {
    const objects: Record<string, Uint8Array> = { a: new Uint8Array(2), b: new Uint8Array(1) };
    const fake = {
      list: async () => Object.keys(objects),
      get: async (key: string) => objects[key] ?? new Uint8Array(),
    };
    expect(await totalBytes(fake, "")).toBe(3);
  });

  it("D: the billing policy runs against a recording notifier, no mail server", async () => {
    const now = new Date("2026-12-07T00:00:00Z");
    const sent: string[] = [];
    const notifier: Notifier = { notify: async (to) => void sent.push(to) };
    const day = 86_400_000;
    const n = await sendReminders(notifier, now, [
      { id: "1", email: "a@example.com", due: new Date(now.getTime() - day), paid: false },
      { id: "2", email: "b@example.com", due: new Date(now.getTime() + day), paid: false },
      { id: "3", email: "c@example.com", due: new Date(now.getTime() - 3 * day), paid: true },
    ]);
    expect(n).toBe(1);
    expect(sent).toEqual(["a@example.com"]);
  });
});
