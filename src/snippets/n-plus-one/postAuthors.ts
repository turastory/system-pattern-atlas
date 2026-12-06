/**
 * Loading a page of posts with each post's author, three ways:
 *
 * - `lazyAuthors` is what lazy loading in an ORM does: one query for the posts, then one query
 *   per post when its author is first read. That is 1 + N queries, one round trip each.
 * - `joinAuthors` asks once with a JOIN (Rails eager_load, Django select_related). One round
 *   trip; the author's columns repeat on every row that shares the author.
 * - `preloadAuthors` asks twice: the posts, then every author they need in one query
 *   (`WHERE id = ANY($1)` with an array of ids, the same rows as an IN list; Rails preload, Django
 *   prefetch_related). Two round trips whatever N is.
 *
 * `countQueries` wraps a database handle so a test can assert the number of queries, the way
 * GitLab's QueryRecorder catches N+1 queries in specs. The recorded n-plus-one runs on this
 * page call this file against PostgreSQL 17.
 */
export type Row = Record<string, unknown>;

export interface Db {
  /** Runs one statement with positional parameters ($1, $2...) and returns its rows. */
  query(sql: string, params?: readonly unknown[]): Promise<readonly Row[]>;
}

export interface Author {
  readonly id: number;
  readonly name: string;
}

export interface Post {
  readonly id: number;
  readonly title: string;
  readonly author: Author;
}

const POSTS = "SELECT id, author_id, title FROM posts ORDER BY id DESC LIMIT $1";

export async function lazyAuthors(db: Db, limit: number): Promise<Post[]> {
  const posts = await db.query(POSTS, [limit]);
  const result: Post[] = [];
  for (const post of posts) {
    // The ORM loads the association the first time the loop reads it: one query per post.
    const [author] = await db.query("SELECT id, name FROM authors WHERE id = $1", [post.author_id]);
    result.push(toPost(post, author!));
  }
  return result;
}

export async function joinAuthors(db: Db, limit: number): Promise<Post[]> {
  const rows = await db.query(
    `SELECT p.id, p.title, p.author_id, a.name AS author_name
       FROM (SELECT id, author_id, title FROM posts ORDER BY id DESC LIMIT $1) p
       JOIN authors a ON a.id = p.author_id
      ORDER BY p.id DESC`,
    [limit],
  );
  return rows.map((row) => toPost(row, { id: row.author_id, name: row.author_name }));
}

export async function preloadAuthors(db: Db, limit: number): Promise<Post[]> {
  const posts = await db.query(POSTS, [limit]);
  const ids = [...new Set(posts.map((post) => Number(post.author_id)))];
  if (ids.length === 0) return [];
  const authors = await db.query("SELECT id, name FROM authors WHERE id = ANY($1)", [ids]);
  const byId = new Map(authors.map((author) => [Number(author.id), author]));
  return posts.map((post) => toPost(post, byId.get(Number(post.author_id))!));
}

function toPost(post: Row, author: Row): Post {
  return {
    id: Number(post.id),
    title: String(post.title),
    author: { id: Number(author.id), name: String(author.name) },
  };
}

/** Wraps `db` and counts the statements sent through it. */
export function countQueries(db: Db): { readonly db: Db; readonly count: () => number } {
  let count = 0;
  return {
    db: {
      query: (sql, params) => {
        count++;
        return db.query(sql, params);
      },
    },
    count: () => count,
  };
}
