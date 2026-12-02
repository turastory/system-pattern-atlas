/** An item that holds a row of a fixed pool (a worker, a connection, a bulkhead permit). */
export interface SlotItem {
  /** Increases in start order: an id above every id seen so far is a new item. */
  readonly id: number;
  readonly startedAt: number;
  /** null while the item still holds its slot. */
  readonly endedAt: number | null;
}
