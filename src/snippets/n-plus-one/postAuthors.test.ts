import { describe, expect, it } from "vitest";

import {
  countQueries,
  joinAuthors,
  lazyAuthors,
  preloadAuthors,
  type Db,
  type Row,
} from "@/snippets/n-plus-one/postAuthors";

// 1000 posts, written by authors 1 to 7 in turn, answered from memory.
const fake: Db = {
  async query(sql, params = []) {
    const limit = Number(params[0]);
    const newest = Array.from({ length: limit }, (_, i) => 1000 - i);
    if (sql.startsWith("SELECT id, author_id, title FROM posts"))
      return newest.map((id) => ({ id, author_id: (id % 7) + 1, title: `post ${id}` }));
    if (sql.startsWith("SELECT id, name FROM authors WHERE id = $1"))
      return [{ id: params[0], name: `author ${String(params[0])}` }];
    if (sql.startsWith("SELECT id, name FROM authors WHERE id = ANY($1)"))
      return (params[0] as number[]).map((id) => ({ id, name: `author ${id}` }));
    if (sql.includes("JOIN authors"))
      return newest.map((id): Row => ({
        id,
        title: `post ${id}`,
        author_id: (id % 7) + 1,
        author_name: `author ${(id % 7) + 1}`,
      }));
    throw new Error(`unexpected query ${sql}`);
  },
};

describe("loading posts with their authors", () => {
  it("sends 1 + N queries with lazy loading", async () => {
    const counted = countQueries(fake);
    const posts = await lazyAuthors(counted.db, 100);
    expect(posts).toHaveLength(100);
    expect(counted.count()).toBe(101);
  });

  it("sends one query with a JOIN and two with preloading, whatever the page size", async () => {
    for (const limit of [10, 100, 500]) {
      const join = countQueries(fake);
      const preload = countQueries(fake);
      const [joined, preloaded] = await Promise.all([
        joinAuthors(join.db, limit),
        preloadAuthors(preload.db, limit),
      ]);
      expect([join.count(), preload.count()]).toEqual([1, 2]);
      expect(preloaded).toEqual(joined);
    }
  });

  it("returns the same posts all three ways", async () => {
    const lazy = await lazyAuthors(fake, 10);
    expect(await preloadAuthors(fake, 10)).toEqual(lazy);
    expect(lazy[0]).toEqual({ id: 1000, title: "post 1000", author: { id: 7, name: "author 7" } });
  });
});
