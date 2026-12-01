/**
 * Dual write: a service updates a product row in its database and then the same product in a
 * search index, with no transaction spanning both. This file shows the antipattern, a narrower
 * fix (versioned writes), and the fix that removes the second write (index from the change log).
 *
 *   CREATE TABLE products (
 *     id      bigint PRIMARY KEY,
 *     price   int    NOT NULL,
 *     version bigint NOT NULL DEFAULT 1   -- bumped by every UPDATE; used as the index version
 *   );
 *
 * The index follows Elasticsearch's `version_type=external` rule: a write is applied only when
 * its version is strictly higher than the stored one (or no document exists); otherwise the
 * request fails with a version conflict (409). Same rule in the Elasticsearch 8.19 reference and
 * the 9.x API docs: https://www.elastic.co/docs/api/doc/elasticsearch/operation/operation-index
 */

export interface ProductDoc {
  readonly id: number;
  readonly price: number;
}

export interface ProductDatabase {
  /**
   * UPDATE products SET price = $2, version = version + 1 WHERE id = $1 RETURNING version,
   * in its own transaction. Resolves with the new version after COMMIT; rejects on rollback.
   */
  updatePrice(id: number, price: number): Promise<number>;
}

export type IndexResult = "applied" | "conflict";

export interface SearchIndex {
  /** PUT /products/_doc/{id}, with `?version={v}&version_type=external` when a version is given. */
  put(doc: ProductDoc, externalVersion?: number): Promise<IndexResult>;
  /** DELETE /products/_doc/{id}, versioned the same way. */
  delete(id: number, externalVersion?: number): Promise<IndexResult>;
}

/* ---------- The antipattern ---------- */

/**
 * Commits the row, then indexes it. Two things go wrong, and no retry inside this function
 * fixes either:
 * - The process dies (or the index call fails for good) between the two writes: the row is
 *   committed and the index keeps the old price. Nothing records that a write is owed.
 * - Two requests update the same product at once: the database applies them in lock order, but
 *   the two index requests race over the network and may land in the other order. The index then
 *   keeps the older price for good, because an unversioned PUT always wins.
 * Indexing first (then committing) only swaps the first failure: a rolled-back transaction
 * leaves a price in the index that the database never had.
 */
export async function updatePriceDualWrite(
  db: ProductDatabase,
  index: SearchIndex,
  id: number,
  price: number,
): Promise<void> {
  await db.updatePrice(id, price);
  // A crash here loses the index update.
  await index.put({ id, price });
}

/* ---------- A narrower fix: version the second write ---------- */

/**
 * Sends the row version with the index write. A late, older write is now rejected instead of
 * overwriting a newer one, so the ordering race goes away. A crash between the writes still
 * leaves the index behind until the next update of the same product.
 */
export async function updatePriceVersioned(
  db: ProductDatabase,
  index: SearchIndex,
  id: number,
  price: number,
): Promise<IndexResult> {
  const version = await db.updatePrice(id, price);
  // A conflict means a newer version is already indexed: nothing to do.
  return index.put({ id, price }, version);
}

/* ---------- The fix: write only the database, index from its change log ---------- */

/**
 * One record of a CDC topic after Debezium's ExtractNewRecordState and ExtractField$Key
 * transforms (see elasticsearch-sink.json): the key is the row id, the value is the row after the
 * change, and a delete arrives as a tombstone (value null).
 */
export interface ChangeRecord {
  readonly key: number;
  readonly value: { readonly id: number; readonly price: number } | null;
  /** Kafka offset. All records of one key sit in one partition, so offsets grow per key. */
  readonly offset: number;
}

/**
 * What the Elasticsearch sink connector does with `key.ignore=false` and
 * `behavior.on.null.values=delete`: the record key becomes the document id and the Kafka offset
 * becomes the external version. A redelivered or out-of-order record is rejected as a conflict,
 * which the connector treats as expected and skips.
 */
export function applyChangeRecord(index: SearchIndex, record: ChangeRecord): Promise<IndexResult> {
  return record.value === null
    ? index.delete(record.key, record.offset)
    : index.put({ id: record.value.id, price: record.value.price }, record.offset);
}

/* ---------- The index rule, and an in-memory index that follows it ---------- */

/** Elasticsearch `version_type=external`: apply only a strictly higher version. */
export function acceptsExternalVersion(stored: number | undefined, incoming: number): boolean {
  return stored === undefined || incoming > stored;
}

interface Stored {
  readonly doc: ProductDoc | null;
  readonly version: number | undefined;
}

/**
 * An index with the external-version rule, for tests and the simulation. A versioned delete
 * keeps the version (as Elasticsearch does for a while after a delete), so an older write that
 * arrives later can't bring the document back.
 */
export class MemoryIndex implements SearchIndex {
  private readonly stored: Record<number, Stored> = {};

  get(id: number): { readonly doc: ProductDoc | null; readonly version: number | undefined } {
    return this.stored[id] ?? { doc: null, version: undefined };
  }

  put(doc: ProductDoc, externalVersion?: number): Promise<IndexResult> {
    return Promise.resolve(this.write(doc.id, doc, externalVersion));
  }

  delete(id: number, externalVersion?: number): Promise<IndexResult> {
    return Promise.resolve(this.write(id, null, externalVersion));
  }

  /** The synchronous core of put and delete. */
  write(id: number, doc: ProductDoc | null, externalVersion?: number): IndexResult {
    const current = this.get(id);
    if (externalVersion === undefined) {
      this.stored[id] = { doc, version: current.version };
      return "applied";
    }
    if (!acceptsExternalVersion(current.version, externalVersion)) return "conflict";
    this.stored[id] = { doc, version: externalVersion };
    return "applied";
  }
}
