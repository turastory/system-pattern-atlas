/**
 * Where a table's rows live and which pages a lookup reads, in two storage layouts:
 *
 * - HeapTable (PostgreSQL): rows go to the end of the heap in insert order, and the primary key
 *   index points at each row's heap page. CLUSTER rewrites the heap once in an index's order.
 * - ClusteredTable (MySQL InnoDB): the primary key B-tree is the table. Its leaf pages hold whole
 *   rows sorted by id, and a secondary index entry holds (customer, id), so a row found through
 *   it is looked up again in the primary key tree.
 *
 * Pages hold a fixed number of rows instead of bytes, and each tree is two levels: one root page,
 * then the leaves. A full leaf splits in half, except when the new id goes past the end of the
 * last leaf: then a new leaf starts with it and the full one stays full.
 */

export interface Row {
  readonly id: number;
  readonly customer: string;
}

export type Structure = "pk-index" | "heap" | "primary-root" | "primary-leaf" | "secondary";

/** One page read: which structure, which page in it, and the rows taken from it. */
export interface PageRead {
  readonly structure: Structure;
  readonly page: number;
  readonly ids: readonly number[];
}

export interface Lookup {
  readonly rows: readonly Row[];
  readonly reads: readonly PageRead[];
}

/** PostgreSQL's layout: a heap in insert order and a primary key index beside it. */
export class HeapTable {
  private pages: Row[][] = [];

  constructor(readonly rowsPerPage: number) {}

  /** Appends to the last heap page, or starts a new one when it is full. */
  insert(row: Row): void {
    const last = this.pages.at(-1);
    if (last && last.length < this.rowsPerPage) last.push(row);
    else this.pages.push([row]);
  }

  heapPages(): readonly (readonly Row[])[] {
    return this.pages;
  }

  /** The heap page that holds `id`, or -1. */
  pageOf(id: number): number {
    return this.pages.findIndex((page) => page.some((row) => row.id === id));
  }

  /** Index Scan on the primary key: the index page, then each row's heap page in id order. */
  rangeById(from: number, to: number): Lookup {
    const rows = this.pages
      .flat()
      .filter((row) => row.id >= from && row.id <= to)
      .sort((a, b) => a.id - b.id);
    const reads: PageRead[] = [
      { structure: "pk-index", page: 0, ids: rows.map((row) => row.id) },
      ...rows.map((row) => ({
        structure: "heap" as const,
        page: this.pageOf(row.id),
        ids: [row.id],
      })),
    ];
    return { rows, reads };
  }

  /** Heap pages holding at least one row that matches. */
  pagesWith(match: (row: Row) => boolean): number[] {
    return this.pages.flatMap((page, index) => (page.some(match) ? [index] : []));
  }

  /**
   * CLUSTER: rewrites the heap once, sorted by `compare`. Rows inserted afterwards go to the end
   * again; the order is not kept.
   */
  cluster(compare: (a: Row, b: Row) => number): void {
    const rows = this.pages.flat().sort(compare);
    this.pages = [];
    for (const row of rows) this.insert(row);
  }
}

/** InnoDB's layout: the rows live in the leaves of the primary key B-tree. */
export class ClusteredTable {
  private leaves: Row[][] = [];
  private splitCount = 0;

  constructor(readonly rowsPerPage: number) {}

  insert(row: Row): void {
    if (this.leaves.length === 0) {
      this.leaves.push([row]);
      return;
    }
    let index = 0;
    for (let i = 0; i < this.leaves.length; i++) if (this.leaves[i]![0]!.id <= row.id) index = i;
    const leaf = this.leaves[index]!;
    const at = leaf.findIndex((other) => other.id > row.id);
    const position = at === -1 ? leaf.length : at;
    if (leaf.length < this.rowsPerPage) {
      leaf.splice(position, 0, row);
      return;
    }
    this.splitCount += 1;
    if (index === this.leaves.length - 1 && position === leaf.length) {
      this.leaves.push([row]);
      return;
    }
    leaf.splice(position, 0, row);
    this.leaves.splice(index + 1, 0, leaf.splice(Math.ceil(leaf.length / 2)));
  }

  leafPages(): readonly (readonly Row[])[] {
    return this.leaves;
  }

  splits(): number {
    return this.splitCount;
  }

  /** The leaf that holds `id`, or -1. */
  leafOf(id: number): number {
    return this.leaves.findIndex((leaf) => leaf.some((row) => row.id === id));
  }

  /** Primary key range: the root, then each leaf the range covers. The rows are in those leaves. */
  rangeById(from: number, to: number): Lookup {
    const rows = this.leaves.flat().filter((row) => row.id >= from && row.id <= to);
    const leaves = [...new Set(rows.map((row) => this.leafOf(row.id)))];
    const reads: PageRead[] = [
      { structure: "primary-root", page: 0, ids: [] },
      ...leaves.map((page) => ({
        structure: "primary-leaf" as const,
        page,
        ids: rows.filter((row) => this.leafOf(row.id) === page).map((row) => row.id),
      })),
    ];
    return { rows, reads };
  }

  /**
   * WHERE customer = ? through the secondary index on customer. Its entries are (customer, id).
   * When the query needs only those columns (`idOnly`), the index answers it. Otherwise each id is
   * searched again from the primary key root down to its leaf.
   */
  bySecondary(customer: string, idOnly: boolean): Lookup {
    const rows = this.leaves
      .flat()
      .filter((row) => row.customer === customer)
      .sort((a, b) => a.id - b.id);
    const reads: PageRead[] = [{ structure: "secondary", page: 0, ids: rows.map((row) => row.id) }];
    if (!idOnly)
      for (const row of rows)
        reads.push(
          { structure: "primary-root", page: 0, ids: [] },
          { structure: "primary-leaf", page: this.leafOf(row.id), ids: [row.id] },
        );
    return { rows, reads };
  }
}
