/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: the cart tree as an
 * indented list, and cells or bars that light up one at a time after the event.
 */

/** Share of the loop before the event lands; cells light up after it. */
export const EVENT_AT = 0.15;
/** Share of the loop by which every cell has lit up. */
export const ALL_LIT_AT = 0.8;

/** How many cells have lit up at `share` (0 to 1) of the loop. */
export function litCount(cells: number, share: number): number {
  if (share < EVENT_AT) return 0;
  return Math.min(cells, Math.floor(((share - EVENT_AT) / (ALL_LIT_AT - EVENT_AT)) * cells) + 1);
}

/** Width of a bar scaled to the largest value, grown in over `share`. */
export function barWidth(value: number, max: number, full: number, share: number): number {
  const grown = Math.min(1, Math.max(0, (share - EVENT_AT) / (ALL_LIT_AT - EVENT_AT)));
  return (value / max) * full * grown;
}

export type NodeKind = "bundle" | "product" | "giftCard";

/** One row of the cart tree as the lab builds it (lab Cart()). */
export interface TreeRow {
  readonly name: string;
  readonly kind: NodeKind;
  readonly depth: number;
  /** Price in won for a leaf, discount in percent for a bundle. */
  readonly value: number;
}

const BEFORE: readonly TreeRow[] = [
  { name: "home office", kind: "bundle", depth: 0, value: 0 },
  { name: "desk set", kind: "bundle", depth: 1, value: 10 },
  { name: "lamp", kind: "product", depth: 2, value: 30000 },
  { name: "mat", kind: "product", depth: 2, value: 20000 },
  { name: "chair", kind: "product", depth: 1, value: 150000 },
];

const GIFT_CARD: TreeRow = { name: "gift card", kind: "giftCard", depth: 1, value: 50000 };

/** The cart before the GiftCard kind exists, or after it is added. */
export function treeRows(withGiftCard: boolean): readonly TreeRow[] {
  return withGiftCard ? [...BEFORE, GIFT_CARD] : BEFORE;
}
