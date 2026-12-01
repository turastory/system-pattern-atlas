import { describe, expect, it } from "vitest";

import {
  inFlightAt,
  outcomeTable,
  PRICES,
  PRODUCT_ID,
  runScenario,
  stateAt,
  STEP_MS,
  THUMBNAIL_SCENARIO,
  type Fault,
  type SimulationParams,
} from "@/entities/pattern/catalog/dual-write/simulation";
import {
  MemoryIndex,
  updatePriceDualWrite,
  updatePriceVersioned,
  type IndexResult,
  type ProductDatabase,
  type ProductDoc,
  type SearchIndex,
} from "@/snippets/dual-write/dualWrite";

describe("dual-write simulation", () => {
  it("pins every outcome of a plain dual write", () => {
    expect(outcomeTable("dual-write")).toEqual([
      { writeOrder: "db-first", fault: "none", outcome: "consistent" },
      { writeOrder: "db-first", fault: "reorder", outcome: "stale-order" },
      { writeOrder: "db-first", fault: "b-crash", outcome: "missing-update" },
      { writeOrder: "db-first", fault: "b-rollback", outcome: "consistent" },
      { writeOrder: "index-first", fault: "none", outcome: "consistent" },
      { writeOrder: "index-first", fault: "reorder", outcome: "stale-order" },
      { writeOrder: "index-first", fault: "b-crash", outcome: "phantom" },
      { writeOrder: "index-first", fault: "b-rollback", outcome: "phantom" },
    ]);
  });

  it("fixes the ordering race with versions but not the lost second write", () => {
    expect(outcomeTable("versioned")).toEqual([
      { writeOrder: "db-first", fault: "none", outcome: "consistent" },
      { writeOrder: "db-first", fault: "reorder", outcome: "consistent" },
      { writeOrder: "db-first", fault: "b-crash", outcome: "missing-update" },
      { writeOrder: "db-first", fault: "b-rollback", outcome: "consistent" },
    ]);
    const reordered = runScenario({ mode: "versioned", writeOrder: "db-first", fault: "reorder" });
    expect(reordered.final.counters).toEqual({
      commits: 2,
      rollbacks: 0,
      indexWrites: 1,
      conflicts: 1,
    });
    expect(reordered.final.index).toEqual({ price: 120, version: 3 });
  });

  it("stays consistent under every fault when the index is fed from the log", () => {
    expect(outcomeTable("cdc").map((row) => row.outcome)).toEqual([
      "consistent",
      "consistent",
      "consistent",
      "consistent",
    ]);
    const redelivered = runScenario({ mode: "cdc", writeOrder: "db-first", fault: "reorder" });
    expect(redelivered.final.topic).toEqual([
      { offset: 0, price: 90 },
      { offset: 1, price: 100 },
      { offset: 2, price: 120 },
    ]);
    expect(redelivered.final.index).toEqual({ price: 120, version: 2 });
    expect(redelivered.events.at(-1)?.kind).toBe("index-conflict");
  });

  it("indexes later in cdc mode: one step to read the log, one to write the index", () => {
    const trace = runScenario({ mode: "cdc", writeOrder: "db-first", fault: "none" });
    const commitA = trace.events.find((event) => event.kind === "commit" && event.from === "A");
    const indexA = trace.events.find(
      (event) => event.kind === "index-write" && event.price === 100,
    );
    expect((indexA?.at ?? 0) - (commitA?.at ?? 0)).toBe(2 * STEP_MS);
  });

  it("shows the reorder of the thumbnail: A's index write is in flight after B's lands", () => {
    const trace = runScenario(THUMBNAIL_SCENARIO.params);
    const bIndexed = trace.events.find(
      (event) => event.kind === "index-write" && event.from === "B",
    );
    const flying = inFlightAt(trace, bIndexed?.at ?? 0);
    expect(flying.map((event) => [event.from, event.kind])).toEqual([["A", "index-write"]]);
    const still = stateAt(trace, THUMBNAIL_SCENARIO.stillAtMs).state;
    expect(still.db.price).toBe(120);
    expect(still.index.price).toBe(100);
    expect(trace.endsAt).toBeLessThan(THUMBNAIL_SCENARIO.stillAtMs);
    expect(stateAt(trace, 0).state.index.price).toBe(90);
  });
});

/*
 * Cross-check: the TypeScript example, run on fakes in the simulation's order, ends in the same
 * database row and search document as the model.
 */
class FakeDatabase implements ProductDatabase {
  price = 90;
  version = 1;
  updatePrice(_id: number, price: number): Promise<number> {
    this.price = price;
    this.version += 1;
    return Promise.resolve(this.version);
  }
}

class HeldIndex implements SearchIndex {
  readonly held: (() => void)[] = [];
  constructor(readonly target: MemoryIndex) {}
  put(doc: ProductDoc, externalVersion?: number): Promise<IndexResult> {
    return new Promise((resolve) => {
      this.held.push(() => resolve(this.target.write(doc.id, doc, externalVersion)));
    });
  }
  delete(): Promise<IndexResult> {
    return Promise.reject(new Error("not used"));
  }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function runExample(mode: "dual-write" | "versioned", fault: Fault) {
  const db = new FakeDatabase();
  const index = new MemoryIndex();
  index.write(PRODUCT_ID, { id: PRODUCT_ID, price: 90 }, mode === "versioned" ? 1 : undefined);
  const held = new HeldIndex(index);
  const update = mode === "versioned" ? updatePriceVersioned : updatePriceDualWrite;
  const a = update(db, held, PRODUCT_ID, PRICES.A);
  await settle();
  const b = update(db, held, PRODUCT_ID, PRICES.B);
  await settle();
  const [releaseA, releaseB] = held.held;
  if (fault === "reorder") {
    releaseB?.();
    releaseA?.();
  } else if (fault === "b-crash") {
    releaseA?.(); // B's index write never happens
  } else {
    releaseA?.();
    releaseB?.();
  }
  await Promise.race([Promise.all([a, b]), settle()]);
  const { doc } = index.get(PRODUCT_ID);
  return { db: db.price, index: doc?.price };
}

describe("dual-write simulation against the TypeScript example", () => {
  const cases: [SimulationParams["mode"] & ("dual-write" | "versioned"), Fault][] = [
    ["dual-write", "none"],
    ["dual-write", "reorder"],
    ["dual-write", "b-crash"],
    ["versioned", "reorder"],
    ["versioned", "b-crash"],
  ];
  it.each(cases)("%s with %s ends the same", async (mode, fault) => {
    const model = runScenario({ mode, writeOrder: "db-first", fault }).final;
    expect(await runExample(mode, fault)).toEqual({ db: model.db.price, index: model.index.price });
  });
});
