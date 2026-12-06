import { STATE } from "@/shared/sim/palette";
import { hash32, HashRing, moduloNode } from "@/snippets/consistent-hashing/ring";

/**
 * Ring drawings shared by the story scenes and the card thumbnail. They run ring.ts live on 48
 * sample keys, so the card does not load the recorded runs.
 */

export const NODES_4 = ["node-0", "node-1", "node-2", "node-3"] as const;
export const NEW_NODE = "node-4";
export const SAMPLE_KEYS = Array.from({ length: 48 }, (_, i) => `key-${i}`);

export interface RingSample {
  /** Node points as fractions of the ring, after node-4 joined. */
  readonly points: readonly { readonly at: number; readonly node: string }[];
  readonly keys: readonly {
    readonly at: number;
    readonly before: string;
    readonly after: string;
  }[];
}

const TURN = 2 ** 32;

/** ring.ts on the sample keys: node-0..3, then node-4 added, `vnodes` points per node. */
export function ringSample(vnodes: number): RingSample {
  const ring = new HashRing(NODES_4, vnodes);
  const before = SAMPLE_KEYS.map((key) => ring.nodeFor(key));
  ring.add(NEW_NODE);
  return {
    points: ring.positions.map((point) => ({ at: point.position / TURN, node: point.node })),
    keys: SAMPLE_KEYS.map((key, i) => ({
      at: hash32(key) / TURN,
      before: before[i]!,
      after: ring.nodeFor(key),
    })),
  };
}

/** moduloNode on the sample keys: did each key change node going from four nodes to five? */
export function moduloSample(): readonly boolean[] {
  const five = [...NODES_4, NEW_NODE];
  return SAMPLE_KEYS.map((key) => moduloNode(key, NODES_4) !== moduloNode(key, five));
}

/** A point at fraction `at` of a ring centred on (cx, cy), clockwise from the top. */
export function onRing(cx: number, cy: number, r: number, at: number): [number, number] {
  const angle = at * 2 * Math.PI - Math.PI / 2;
  return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
}

/** Amber for keys that moved or load over the cap, blue for the new node and bounded loads. */
export const MOVED_COLOR = STATE.block.strong;
export const NEW_COLOR = STATE.probe.strong;

/** Percent with one decimal: 0.797 becomes "79.7%". */
export function percent(fraction: number): string {
  return `${(fraction * 100).toFixed(1)}%`;
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}
