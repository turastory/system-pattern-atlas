import { describe, expect, it } from "vitest";

import {
  decodeCursor,
  encodeCursor,
  keysetPage,
  offsetPage,
  type Db,
  type Row,
} from "@/snippets/keyset-pagination/keyset";

// Events in memory, three per second of created_at like the recorded runs. The fake answers
// the snippet's two query shapes and counts the rows it reads to answer them.
function fakeDb(count: number) {
  const events: Row[] = Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    created_at_text: `2026-01-01 00:${String(Math.floor((i + 1) / 3 / 60)).padStart(2, "0")}:${String(Math.floor((i + 1) / 3) % 60).padStart(2, "0")}+00`,
    title: `event ${i + 1}`,
  }));
  const newestFirst = () =>
    [...events].sort((a, b) =>
      a.created_at_text === b.created_at_text
        ? Number(b.id) - Number(a.id)
        : String(b.created_at_text).localeCompare(String(a.created_at_text)),
    );
  let read = 0;
  const db: Db = {
    async query(sql, params = []) {
      const rows = newestFirst();
      if (sql.includes("OFFSET")) {
        const [limit, offset] = params.map(Number);
        read += offset! + limit!;
        return rows.slice(offset, offset! + limit!);
      }
      if (sql.includes("WHERE (created_at, id) < ($1::timestamptz, $2)")) {
        const [createdAt, id, limit] = params as [string, number, number];
        const start = rows.findIndex(
          (row) =>
            String(row.created_at_text) < createdAt ||
            (row.created_at_text === createdAt && Number(row.id) < id),
        );
        read += limit;
        return rows.slice(start, start + limit);
      }
      read += Number(params[0]);
      return rows.slice(0, Number(params[0]));
    },
  };
  return {
    db,
    events,
    read: () => read,
    insert(id: number) {
      events.push({ id, created_at_text: "2026-01-01 23:59:59+00", title: `event ${id}` });
    },
  };
}

describe("paging through events", () => {
  it("returns the same rows with OFFSET and with a cursor", async () => {
    const { db } = fakeDb(1000);
    let page = await keysetPage(db, 20);
    for (let n = 1; n < 10; n++) {
      page = await keysetPage(db, 20, page.next);
      expect(page.events.map((e) => e.id)).toEqual((await offsetPage(db, n, 20)).map((e) => e.id));
    }
  });

  it("reads one page with a cursor however deep it is", async () => {
    const fake = fakeDb(1000);
    const first = await keysetPage(fake.db, 20);
    const deep = (await offsetPage(fake.db, 40, 20)).at(-1)!;
    const before = fake.read();
    await keysetPage(fake.db, 20, encodeCursor({ createdAt: deep.createdAt, id: deep.id }));
    expect(fake.read() - before).toBe(20);
    expect(first.next).toBeDefined();
  });

  it("repeats rows on the next OFFSET page after an insert, not with a cursor", async () => {
    const fake = fakeDb(100);
    const offsetFirst = await offsetPage(fake.db, 0, 20);
    const keysetFirst = await keysetPage(fake.db, 20);
    for (let id = 1001; id <= 1005; id++) fake.insert(id);
    const offsetSecond = await offsetPage(fake.db, 1, 20);
    const keysetSecond = await keysetPage(fake.db, 20, keysetFirst.next);
    const seen = new Set(offsetFirst.map((e) => e.id));
    expect(offsetSecond.filter((e) => seen.has(e.id))).toHaveLength(5);
    expect(keysetSecond.events.some((e) => seen.has(e.id))).toBe(false);
  });

  it("ends without a cursor and rejects a broken one", async () => {
    const { db } = fakeDb(30);
    const first = await keysetPage(db, 20);
    const last = await keysetPage(db, 20, first.next);
    expect(last.events).toHaveLength(10);
    expect(last.next).toBeUndefined();
    expect(() => decodeCursor("bm90IGEgY3Vyc29y")).toThrow("invalid cursor");
    expect(decodeCursor(encodeCursor({ createdAt: "2026-01-01 00:00:01+00", id: 3 }))).toEqual({
      createdAt: "2026-01-01 00:00:01+00",
      id: 3,
    });
  });
});
