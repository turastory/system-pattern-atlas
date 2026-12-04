import { describe, expect, it } from "vitest";

import {
  compare,
  EMPTY_CONTEXT,
  increment,
  merge,
  VersionedStore,
} from "@/snippets/vector-clock/vectorClock";

describe("vector clock", () => {
  it("compares entry by entry", () => {
    expect(compare({ r1: 1 }, { r1: 1, r2: 1 })).toBe("before");
    expect(compare({ r1: 2, r2: 1 }, { r1: 1, r2: 1 })).toBe("after");
    expect(compare({ r1: 1 }, { r1: 1, r2: 0 })).toBe("equal");
    expect(compare({ r1: 2 }, { r1: 1, r2: 1 })).toBe("concurrent");
  });

  it("merges with the entrywise maximum and increments one entry", () => {
    expect(merge({ r1: 2 }, { r1: 1, r2: 1 })).toEqual({ r1: 2, r2: 1 });
    expect(increment({ r1: 2, r2: 1 }, "r1")).toEqual({ r1: 3, r2: 1 });
  });
});

describe("VersionedStore", () => {
  it("replaces a version the writer had read", () => {
    const store = new VersionedStore({ resolve: "siblings" });
    store.write("milk", EMPTY_CONTEXT, "r1", 100);
    store.write("milk,bread", store.read().context, "r2", 200);
    expect(store.read().values).toEqual(["milk,bread"]);
  });

  it("keeps concurrent writes as siblings, and a merged write replaces both", () => {
    const store = new VersionedStore({ resolve: "siblings" });
    store.write("milk", EMPTY_CONTEXT, "r1", 100);
    const seen = store.read().context;
    store.write("milk,eggs", seen, "r1", 200);
    store.write("milk,bread", seen, "r2", 300);
    expect(store.versions.map((version) => version.clock)).toEqual([{ r1: 2 }, { r1: 1, r2: 1 }]);
    store.write("milk,eggs,bread", store.read().context, "r1", 400);
    expect(store.versions.map((version) => [version.value, version.clock])).toEqual([
      ["milk,eggs,bread", { r1: 3, r2: 1 }],
    ]);
  });

  it("drops the earlier write under last write wins", () => {
    const store = new VersionedStore({ resolve: "last-write-wins" });
    store.write("milk", EMPTY_CONTEXT, "r1", 100);
    const seen = store.read().context;
    store.write("milk,eggs", seen, "r1", 200);
    store.write("milk,bread", seen, "r2", 300);
    expect(store.read().values).toEqual(["milk,bread"]);
  });

  it("ignores a version that an existing one already covers", () => {
    const store = new VersionedStore({ resolve: "siblings" });
    const first = store.write("milk", EMPTY_CONTEXT, "r1", 100);
    store.write("milk,bread", store.read().context, "r2", 200);
    store.receive(first);
    expect(store.read().values).toEqual(["milk,bread"]);
  });

  it("makes a descendant look concurrent once truncation drops an entry", () => {
    const run = (maxEntries?: number) => {
      const store = new VersionedStore({ resolve: "siblings", maxEntries });
      const lagging = new VersionedStore({ resolve: "siblings" });
      const first = store.write("v1", EMPTY_CONTEXT, "n1", 100);
      lagging.receive(first);
      store.write("v2", store.read().context, "n2", 200);
      const third = store.write("v3", store.read().context, "n3", 300);
      lagging.receive(third);
      return { third, values: lagging.read().values };
    };
    expect(run().values).toEqual(["v3"]);
    const truncated = run(2);
    expect(truncated.third.clock).toEqual({ n2: 1, n3: 1 });
    expect(truncated.values).toEqual(["v1", "v3"]);
  });
});
