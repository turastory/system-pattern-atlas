/**
 * Paging through events, newest first, two ways:
 *
 * - `offsetPage` asks for page N with LIMIT and OFFSET. The server still reads the skipped rows
 *   and throws them away, and a row inserted or deleted between two requests shifts every page
 *   after it, so a reader sees a row twice or never.
 * - `keysetPage` asks for the rows after the last one already shown:
 *   WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT $3.
 *   id breaks ties between rows with the same created_at, so the order is unique. With an index
 *   on (created_at, id) the server starts right after the cursor and reads only one page.
 *
 * The cursor goes to the client as an opaque string, the way Slack's next_cursor does, so the
 * server can change what is inside. The recorded keyset-pagination runs on this page call this
 * file against PostgreSQL 17.
 */
export type Row = Record<string, unknown>;

export interface Db {
  /** Runs one statement with positional parameters ($1, $2...) and returns its rows. */
  query(sql: string, params?: readonly unknown[]): Promise<readonly Row[]>;
}

export interface Event {
  readonly id: number;
  /** As the database prints it, so the cursor keeps every digit of the timestamp. */
  readonly createdAt: string;
  readonly title: string;
}

export interface Page {
  readonly events: readonly Event[];
  /** Pass to the next keysetPage call; undefined on the last page. */
  readonly next?: string;
}

interface Cursor {
  readonly createdAt: string;
  readonly id: number;
}

export function encodeCursor(cursor: Cursor): string {
  return Buffer.from(JSON.stringify([cursor.createdAt, cursor.id])).toString("base64url");
}

export function decodeCursor(text: string): Cursor {
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(text, "base64url").toString("utf8"));
  } catch {
    throw new Error("invalid cursor");
  }
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    typeof value[0] !== "string" ||
    !Number.isSafeInteger(value[1])
  )
    throw new Error("invalid cursor");
  return { createdAt: value[0], id: value[1] as number };
}

// created_at is read as text under another name: ORDER BY created_at would otherwise sort by the
// text output column instead of the indexed timestamptz column.
const COLUMNS = "SELECT id, created_at::text AS created_at_text, title FROM events";
const ORDER = "ORDER BY created_at DESC, id DESC";

const toEvent = (row: Row): Event => ({
  id: Number(row.id),
  createdAt: String(row.created_at_text),
  title: String(row.title),
});

/** Page `page` (from 0) of `size` rows. */
export async function offsetPage(db: Db, page: number, size: number): Promise<Event[]> {
  const rows = await db.query(`${COLUMNS} ${ORDER} LIMIT $1 OFFSET $2`, [size, page * size]);
  return rows.map(toEvent);
}

/** The first page without `after`, then the page after the cursor the previous call returned. */
export async function keysetPage(db: Db, size: number, after?: string): Promise<Page> {
  const cursor = after === undefined ? undefined : decodeCursor(after);
  const rows = cursor
    ? await db.query(
        `${COLUMNS} WHERE (created_at, id) < ($1::timestamptz, $2) ${ORDER} LIMIT $3`,
        [cursor.createdAt, cursor.id, size],
      )
    : await db.query(`${COLUMNS} ${ORDER} LIMIT $1`, [size]);
  const events = rows.map(toEvent);
  const last = events.at(-1);
  return events.length === size && last
    ? { events, next: encodeCursor({ createdAt: last.createdAt, id: last.id }) }
    : { events };
}
