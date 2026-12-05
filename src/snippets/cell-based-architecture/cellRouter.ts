/**
 * Two ways a cell router maps a partition key (here a tenant id) to a cell, as the AWS
 * Well-Architected guide on cell-based architecture describes them.
 *
 * - moduloCell(): a hash of the key modulo the number of cells. It needs no state beyond the
 *   cell count and spreads keys evenly, but changing the number of cells moves most keys.
 *   AWS suggests a cryptographic hash; this example uses 32-bit FNV-1a to stay small.
 * - CellMap: a full mapping table from every key to its cell. Keys never move unless the control
 *   plane moves them, and new keys go to the cell with the fewest keys. The router depends on the
 *   table for every request.
 *
 * https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/cell-partition.html
 * The entry's router chapter runs both on twelve tenants and then adds a fourth cell.
 */

/** 32-bit FNV-1a of the key's UTF-16 code units. */
export function fnv1a(key: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** The cell index (0-based) of `key` among `cellCount` cells by naive modulo mapping. */
export function moduloCell(key: string, cellCount: number): number {
  if (cellCount < 1) throw new Error("need at least one cell");
  return fnv1a(key) % cellCount;
}

/** A full mapping table: every key has an explicit cell. */
export class CellMap {
  private readonly cells: string[];
  private readonly table = new Map<string, string>();

  constructor(cells: readonly string[], assignments: Readonly<Record<string, string>> = {}) {
    this.cells = [...cells];
    for (const [key, cell] of Object.entries(assignments)) {
      if (!this.cells.includes(cell)) throw new Error(`unknown cell ${cell}`);
      this.table.set(key, cell);
    }
  }

  /** The cell of a known key, or undefined: the router rejects keys it cannot place. */
  cellOf(key: string): string | undefined {
    return this.table.get(key);
  }

  /** Places a new key in the cell with the fewest keys (the first such cell on a tie). */
  place(key: string): string {
    const known = this.table.get(key);
    if (known) return known;
    const count = (cell: string) => [...this.table.values()].filter((c) => c === cell).length;
    const cell = this.cells.reduce((best, c) => (count(c) < count(best) ? c : best));
    this.table.set(key, cell);
    return cell;
  }

  /** Adds an empty cell; existing keys stay where they are. */
  addCell(cell: string): void {
    if (!this.cells.includes(cell)) this.cells.push(cell);
  }

  keysIn(cell: string): string[] {
    return [...this.table].filter(([, c]) => c === cell).map(([key]) => key);
  }
}

/** Keys whose cell differs between two mappings. */
export function movedKeys(
  keys: readonly string[],
  before: (key: string) => string | number | undefined,
  after: (key: string) => string | number | undefined,
): string[] {
  return keys.filter((key) => before(key) !== after(key));
}
