import { describe, expect, it } from "vitest";

import {
  AdjustStock,
  ApplyDiscount,
  Catalog,
  decode,
  encode,
  History,
  SetPrice,
  Worker,
} from "@/snippets/command/catalogCommands";

function seeded(): Catalog {
  const catalog = new Catalog();
  catalog.add("mug", { name: "Mug", priceCents: 1200, stock: 10 });
  catalog.add("tee", { name: "Tee", priceCents: 2500, stock: 4 });
  return catalog;
}

describe("catalog commands", () => {
  it("undoes every command back to the start and redoes them to the end", () => {
    const catalog = seeded();
    const start = catalog.snapshot();
    const history = new History(catalog);
    history.do(new SetPrice("mug", 990));
    history.do(new ApplyDiscount("tee", 15));
    history.do(new AdjustStock("tee", -3));
    const end = catalog.snapshot();
    let more = true;
    while (more) more = history.undo();
    expect(catalog.snapshot()).toEqual(start);
    more = true;
    while (more) more = history.redo();
    expect(catalog.snapshot()).toEqual(end);
  });

  it("puts back the exact price a discount replaced", () => {
    const catalog = new Catalog();
    catalog.add("mug", { name: "Mug", priceCents: 1999, stock: 0 });
    const history = new History(catalog);
    for (let i = 0; i < 1000; i += 1) {
      history.do(new ApplyDiscount("mug", 15));
      history.undo();
    }
    expect(catalog.get("mug").priceCents).toBe(1999);
    // Undoing by arithmetic instead: 1999 to 1699, then 1699 * 100 / 85 rounds down to 1998.
    expect(Math.floor((Math.floor((1999 * 85) / 100) * 100) / 85)).toBe(1998);
  });

  it("writes a command as JSON and reads it back", () => {
    const raw = encode("req-1", new SetPrice("mug", 990));
    expect(raw).toBe('{"type":"set-price","id":"req-1","args":{"sku":"mug","cents":990}}');
    const { id, command } = decode(raw);
    expect(id).toBe("req-1");
    expect(command).toBeInstanceOf(SetPrice);
    expect(command.args()).toEqual({ sku: "mug", cents: 990 });
    expect(() => decode('{"type":"no-such","id":"x","args":{}}')).toThrow("unknown command");
  });

  it("applies a redelivered message once", () => {
    const catalog = seeded();
    const worker = new Worker(catalog);
    const raw = encode("restock-1", new AdjustStock("mug", 5));
    worker.handle(raw);
    worker.handle(raw);
    expect(worker.executed).toBe(1);
    expect(catalog.get("mug").stock).toBe(15);
  });
});
