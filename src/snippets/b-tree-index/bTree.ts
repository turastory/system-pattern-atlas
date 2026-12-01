/**
 * A B+Tree, the structure behind PostgreSQL btree indexes and InnoDB's non-spatial indexes.
 *
 * - Keys live in leaf pages, sorted; leaves are linked both ways so a range or an ORDER BY reads
 *   neighbouring leaves without going back to the root.
 * - Inner pages hold separator keys that route a search; every search reads one page per level.
 * - Composite keys compare column by column, so a search can use any leftmost prefix of them.
 * - An insert into a full leaf splits it. A split at the right end of the tree (a new largest key)
 *   leaves the old page `fillfactor` percent full, as PostgreSQL does. Any other split halves it
 *   in this model; PostgreSQL aims for equal free space on both sides.
 *
 * Keys are assumed unique, as PostgreSQL makes them by adding the heap TID and InnoDB by adding
 * the primary key. Pages hold a fixed number of keys here instead of bytes. The simulation of this entry runs
 * this class.
 */

export type KeyPart = number | string;
/** A key: one value per indexed column, e.g. [customerId, createdAt]. */
export type Key = readonly KeyPart[];

/**
 * Compares the first `length` columns of two keys (all of the shorter key by default). Comparing
 * only a prefix is how a search on (a) uses an index on (a, b).
 */
export function compareKeys(a: Key, b: Key, length = Math.min(a.length, b.length)): number {
  for (let i = 0; i < length; i += 1) {
    const x = a[i] as KeyPart;
    const y = b[i] as KeyPart;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

export interface LeafPage<V> {
  readonly kind: "leaf";
  readonly id: number;
  keys: Key[];
  values: V[];
  prev: number | null;
  next: number | null;
}

export interface InnerPage {
  readonly kind: "inner";
  readonly id: number;
  /** keys[i] is the smallest key reachable through children[i + 1]. */
  keys: Key[];
  children: number[];
}

export type Page<V> = LeafPage<V> | InnerPage;

export interface BTreeOptions {
  /** Keys a page can hold before it splits. */
  readonly maxKeys: number;
  /** Percent of a leaf kept on the left when the rightmost leaf splits (PostgreSQL default 90). */
  readonly fillfactor?: number;
}

/** A bound on a key prefix: `key` may name fewer columns than the index. */
export interface Bound {
  readonly key: Key;
  readonly inclusive: boolean;
}

export interface ScanResult<V> {
  readonly entries: readonly (readonly [Key, V])[];
  /** Page ids in the order they were read: the descent, then leaves. */
  readonly pagesRead: readonly number[];
}

export interface InsertResult {
  /** Pages written: the leaf, plus every page a split created or changed. */
  readonly pagesWritten: readonly number[];
  readonly splits: number;
}

export class BPlusTree<V> {
  readonly maxKeys: number;
  readonly fillfactor: number;
  private readonly pages: Page<V>[] = [];
  private rootId: number;

  constructor({ maxKeys, fillfactor = 90 }: BTreeOptions) {
    if (maxKeys < 3) throw new Error("maxKeys must be at least 3");
    this.maxKeys = maxKeys;
    this.fillfactor = fillfactor;
    this.rootId = this.newLeaf().id;
  }

  get root(): Page<V> {
    return this.page(this.rootId);
  }

  page(id: number): Page<V> {
    const found = this.pages[id];
    if (!found) throw new Error(`no page ${id}`);
    return found;
  }

  /** Levels from root to leaf; a lookup reads this many pages. */
  get height(): number {
    let levels = 1;
    let page = this.root;
    while (page.kind === "inner") {
      page = this.page(page.children[0] as number);
      levels += 1;
    }
    return levels;
  }

  /** Leaves from left to right. */
  leaves(): LeafPage<V>[] {
    let page = this.root;
    while (page.kind === "inner") page = this.page(page.children[0] as number);
    const out: LeafPage<V>[] = [page];
    while (page.next !== null) {
      page = this.page(page.next) as LeafPage<V>;
      out.push(page);
    }
    return out;
  }

  insert(key: Key, value: V): InsertResult {
    const path = this.descend(key, "last");
    const leaf = this.page(path.at(-1) as number) as LeafPage<V>;
    let at = leaf.keys.findIndex((existing) => compareKeys(key, existing, key.length) < 0);
    if (at === -1) at = leaf.keys.length;
    leaf.keys.splice(at, 0, key);
    leaf.values.splice(at, 0, value);
    const written = new Set([leaf.id]);
    let splits = 0;
    if (leaf.keys.length <= this.maxKeys) return { pagesWritten: [...written], splits };

    const appended = leaf.next === null && at === leaf.keys.length - 1;
    let [separator, right]: [Key, Page<V>] = this.splitLeaf(leaf, appended);
    splits += 1;
    written.add(right.id);
    let child: Page<V> = leaf;
    for (let level = path.length - 2; level >= 0; level -= 1) {
      const parent = this.page(path[level] as number) as InnerPage;
      const index = parent.children.indexOf(child.id);
      parent.keys.splice(index, 0, separator);
      parent.children.splice(index + 1, 0, right.id);
      written.add(parent.id);
      if (parent.keys.length <= this.maxKeys) return { pagesWritten: [...written], splits };
      [separator, right] = this.splitInner(parent);
      splits += 1;
      written.add(right.id);
      child = parent;
    }
    // The root split: the tree grows one level.
    const root = this.newInner([separator], [child.id, right.id]);
    this.rootId = root.id;
    written.add(root.id);
    return { pagesWritten: [...written], splits };
  }

  /** Entries whose key starts with `prefix`, in key order. */
  prefix(prefix: Key): ScanResult<V> {
    return this.range({ key: prefix, inclusive: true }, { key: prefix, inclusive: true });
  }

  /**
   * Entries between two bounds, in key order. Bounds compare only the columns they name, so
   * `{ key: [7] }` to `{ key: [7] }` is every key starting with 7.
   */
  range(lower: Bound | null, upper: Bound | null, limit = Infinity): ScanResult<V> {
    const pagesRead = lower ? this.descend(lower.key, "first") : this.leftmostPath();
    let leaf = this.page(pagesRead.at(-1) as number) as LeafPage<V>;
    const entries: [Key, V][] = [];
    for (;;) {
      for (const [i, key] of leaf.keys.entries()) {
        if (lower && !inLower(key, lower)) continue;
        if (upper && !inUpper(key, upper)) return { entries, pagesRead };
        entries.push([key, leaf.values[i] as V]);
        if (entries.length >= limit) return { entries, pagesRead };
      }
      if (leaf.next === null) return { entries, pagesRead };
      // Every key on the next leaf is at least this leaf's upper bound (PostgreSQL keeps it on
      // the page as the high key), so the scan stops without reading a leaf past `upper`.
      const next = this.page(leaf.next) as LeafPage<V>;
      if (upper && next.keys[0] && !inUpper(next.keys[0], upper)) return { entries, pagesRead };
      leaf = next;
      pagesRead.push(leaf.id);
    }
  }

  /** The last `limit` entries starting with `prefix`, newest key first (ORDER BY ... DESC LIMIT). */
  lastWithPrefix(prefix: Key, limit: number): ScanResult<V> {
    const pagesRead = this.descend(prefix, "last");
    let leaf = this.page(pagesRead.at(-1) as number) as LeafPage<V>;
    const entries: [Key, V][] = [];
    for (;;) {
      for (let i = leaf.keys.length - 1; i >= 0; i -= 1) {
        const key = leaf.keys[i] as Key;
        const order = compareKeys(key, prefix, prefix.length);
        if (order > 0) continue;
        if (order < 0) return { entries, pagesRead };
        entries.push([key, leaf.values[i] as V]);
        if (entries.length >= limit) return { entries, pagesRead };
      }
      if (leaf.prev === null || compareKeys(leaf.keys[0] as Key, prefix, prefix.length) < 0) {
        return { entries, pagesRead };
      }
      leaf = this.page(leaf.prev) as LeafPage<V>;
      pagesRead.push(leaf.id);
    }
  }

  /**
   * Root-to-leaf page ids for `key`. "first" finds the leftmost leaf that can hold a key starting
   * with `key`; "last" the rightmost (where a new key equal to it would go).
   */
  private descend(key: Key, side: "first" | "last"): number[] {
    const path = [this.rootId];
    let page = this.root;
    while (page.kind === "inner") {
      let child = 0;
      for (const separator of page.keys) {
        const order = compareKeys(key, separator, key.length);
        // A separator is the first key of its right child. A full key equal to it lives there;
        // a shorter prefix equal to it may also match keys to its left.
        const right = side === "last" || key.length >= separator.length;
        if (order > 0 || (order === 0 && right)) child += 1;
        else break;
      }
      page = this.page(page.children[child] as number);
      path.push(page.id);
    }
    return path;
  }

  private leftmostPath(): number[] {
    const path = [this.rootId];
    let page = this.root;
    while (page.kind === "inner") {
      page = this.page(page.children[0] as number);
      path.push(page.id);
    }
    return path;
  }

  private splitLeaf(leaf: LeafPage<V>, appended: boolean): [Key, LeafPage<V>] {
    const total = leaf.keys.length;
    const keep = appended
      ? Math.min(total - 1, Math.max(1, Math.floor((this.maxKeys * this.fillfactor) / 100)))
      : Math.ceil(total / 2);
    const right = this.newLeaf();
    right.keys = leaf.keys.splice(keep);
    right.values = leaf.values.splice(keep);
    right.next = leaf.next;
    right.prev = leaf.id;
    if (leaf.next !== null) (this.page(leaf.next) as LeafPage<V>).prev = right.id;
    leaf.next = right.id;
    return [right.keys[0] as Key, right];
  }

  private splitInner(page: InnerPage): [Key, InnerPage] {
    const middle = Math.floor(page.keys.length / 2);
    const separator = page.keys[middle] as Key;
    const right = this.newInner(page.keys.splice(middle + 1), page.children.splice(middle + 1));
    page.keys.splice(middle);
    return [separator, right];
  }

  private newLeaf(): LeafPage<V> {
    const leaf: LeafPage<V> = {
      kind: "leaf",
      id: this.pages.length,
      keys: [],
      values: [],
      prev: null,
      next: null,
    };
    this.pages.push(leaf);
    return leaf;
  }

  private newInner(keys: Key[], children: number[]): InnerPage {
    const inner: InnerPage = { kind: "inner", id: this.pages.length, keys, children };
    this.pages.push(inner);
    return inner;
  }
}

function inLower(key: Key, bound: Bound): boolean {
  const order = compareKeys(key, bound.key, bound.key.length);
  return order > 0 || (order === 0 && bound.inclusive);
}

function inUpper(key: Key, bound: Bound): boolean {
  const order = compareKeys(key, bound.key, bound.key.length);
  return order < 0 || (order === 0 && bound.inclusive);
}
