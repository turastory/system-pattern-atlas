/*
 * Stable rows for a fixed pool (workers, connections, bulkhead permits; see README.md). A model
 * usually keeps in-flight work in a plain list, so the same request would jump between rows as
 * others finish. SlotTracker gives each item the lowest slot that was free when it started and
 * keeps it there, then keeps the finished item in its slot until a new one takes the slot, so a
 * row can show how its last request ended.
 */

export interface SlotItem {
  /** Increases in start order: an id above every id seen so far is a new item. */
  readonly id: number;
  readonly startedAt: number;
  /** null while the item still holds its slot. */
  readonly endedAt: number | null;
}

export class SlotTracker<T extends SlotItem> {
  /** The item in each slot: the one holding it, or the last one that held it, or null. */
  readonly holders: (T | null)[];
  private highestId = -Infinity;

  constructor(readonly size: number) {
    this.holders = Array.from({ length: size }, () => null);
  }

  /**
   * Takes every item the model knows now (in flight and recently finished, any order). Holders
   * are refreshed to the newest object with the same id; new items take the lowest slot whose
   * holder had ended by the time they started. Items that find no free slot are skipped.
   */
  update(items: readonly T[]): void {
    const byId = new Map(items.map((item) => [item.id, item]));
    this.holders.forEach((holder, slot) => {
      if (holder) this.holders[slot] = byId.get(holder.id) ?? holder;
    });
    const fresh = items
      .filter((item) => item.id > this.highestId)
      .sort((a, b) => a.startedAt - b.startedAt || a.id - b.id);
    for (const item of fresh) {
      this.highestId = Math.max(this.highestId, item.id);
      const slot = this.holders.findIndex(
        (holder) =>
          holder === null || (holder.endedAt !== null && holder.endedAt <= item.startedAt),
      );
      if (slot !== -1) this.holders[slot] = item;
    }
  }

  /** Slots whose holder is still running. */
  get busy(): number {
    return this.holders.filter((holder) => holder !== null && holder.endedAt === null).length;
  }
}
