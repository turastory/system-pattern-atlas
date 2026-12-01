/**
 * Change data capture consumer: keeps a replica of the `inventory.products` table from the change
 * events that the Debezium MySQL connector in debezium-mysql-connector.json writes to the topic
 * `shop.inventory.products`.
 *
 * The connector reads MySQL's binlog, so the server needs row-based logging with full row images
 * (`binlog_format = ROW`, `binlog_row_image = FULL`) and a unique `server-id`.
 *
 * Each record's key is the primary key (`{ "id": 42 }`). Its value is the change event below, or
 * null for the tombstone that follows a delete (`tombstones.on.delete`). With JsonConverter's
 * default `schemas.enable=true` the event sits under `payload`; this file takes the parsed
 * payload.
 *
 * Delivery is at-least-once: after a crash the connector resumes from the last offset Kafka
 * Connect recorded (every `offset.flush.interval.ms`, a worker setting) and sends some events
 * again. The replica skips an event whose binlog position is not past the one it already applied
 * for that row, so a replayed event changes nothing. Snapshot reads (op "r") all carry the
 * position the snapshot started from, so a streamed event at that same position still applies.
 */

export interface ProductRow {
  readonly id: number;
  readonly name: string;
  readonly price: number;
}

/** Debezium's `source` block for MySQL, reduced to what ordering needs. */
export interface MySqlSource {
  /** Binlog file name, e.g. "mysql-bin.000003". */
  readonly file: string;
  /** Position of the event in that file. */
  readonly pos: number;
  /** Row within the binlog event (one event can change several rows). */
  readonly row: number;
}

export interface ChangeEvent {
  /** c = create, u = update, d = delete, r = read (snapshot). */
  readonly op: "c" | "u" | "d" | "r";
  readonly before: ProductRow | null;
  readonly after: ProductRow | null;
  readonly source: MySqlSource;
  readonly ts_ms: number;
}

export interface ChangeRecord {
  readonly key: { readonly id: number };
  /** null: a tombstone, kept for Kafka log compaction. */
  readonly value: ChangeEvent | null;
}

/**
 * Orders two positions in one MySQL server's binlog: file name first (the numeric suffix is
 * zero-padded), then position, then row. Positions from different servers can't be compared
 * this way; after a failover, compare GTIDs instead.
 */
export function comparePosition(left: MySqlSource, right: MySqlSource): number {
  if (left.file !== right.file) return left.file < right.file ? -1 : 1;
  if (left.pos !== right.pos) return left.pos - right.pos;
  return left.row - right.row;
}

export type ApplyResult = "upserted" | "deleted" | "duplicate" | "tombstone";

interface Applied {
  readonly source: MySqlSource;
  readonly snapshot: boolean;
}

/**
 * A replica of the table, built from change records. Deleted rows keep their last position, so a
 * replayed older event can't bring a row back.
 */
export class Replica {
  private readonly rows: Record<number, ProductRow> = {};
  private readonly applied: Record<number, Applied> = {};

  apply(record: ChangeRecord): ApplyResult {
    const event = record.value;
    // The tombstone repeats the delete for compaction; the delete event already removed the row.
    if (event === null) return "tombstone";
    const id = record.key.id;
    const last = this.applied[id];
    if (last) {
      const order = comparePosition(event.source, last.source);
      // At an equal position only a streamed event over a snapshot read is new.
      const streamedOverSnapshot = last.snapshot && event.op !== "r";
      if (order < 0 || (order === 0 && !streamedOverSnapshot)) return "duplicate";
    }
    this.applied[id] = { source: event.source, snapshot: event.op === "r" };
    if (event.op === "d") {
      delete this.rows[id];
      return "deleted";
    }
    if (event.after) this.rows[id] = event.after;
    return "upserted";
  }

  get(id: number): ProductRow | undefined {
    return this.rows[id];
  }

  /** Rows in primary key order. */
  all(): ProductRow[] {
    return Object.values(this.rows).toSorted((left, right) => left.id - right.id);
  }
}
