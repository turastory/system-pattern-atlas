/**
 * Three nodes make ids one after another and insert them into a small B-tree's leaf pages, run
 * through the snippet's generators (timeOrderedId.ts). Each id is drawn as the order it was
 * made in (1, 2, 3...), placed where its key sorts.
 *
 * Schemes: sequence (one shared counter), random (UUIDv4), time (UUIDv7 with random bits after
 * the millisecond), time-counter (one UuidV7Generator per node: a counter within a millisecond).
 * Scenarios: steady (one id every 2 ms, nodes in turn), burst (n1 makes three ids in one
 * millisecond, twice). `skewMs` sets n3's clock offset.
 *
 * Leaf pages hold `pageCapacity` keys. A full page splits in half, except when the new key goes
 * past the end of the last page: then a new page starts with it and the full page stays full.
 * This split rule is the model's, not a product's. PostgreSQL's nbtree splits a non-rightmost page to
 * even out free space and leaves the left half of a rightmost split fillfactor% full (90 by
 * default), not 100%.
 *
 * Thumbnail scenario (steady, random and time side by side):
 * - The same twelve inserts go into two indexes, one keyed by UUIDv4, one by UUIDv7.
 * - UUIDv7 keys fill pages left to right and leave them full.
 * - UUIDv4 keys land anywhere, split pages in half and leave more, emptier pages.
 */
import { createRng } from "@/shared/sim/rng";
import {
  uuidv4,
  uuidv7,
  UuidV7Generator,
  type IdSource,
} from "@/snippets/time-ordered-id/timeOrderedId";

export const NODES = ["n1", "n2", "n3"] as const;
export type NodeName = (typeof NODES)[number];

export type Scheme = "sequence" | "random" | "time" | "time-counter";
export type ScenarioName = "steady" | "burst";

export interface Params {
  readonly scheme: Scheme;
  readonly scenario: ScenarioName;
  /** Offset of n3's clock in ms. */
  readonly skewMs: number;
  readonly pageCapacity: number;
  readonly seed: number;
}

export const DEFAULT_PARAMS: Params = {
  scheme: "time",
  scenario: "steady",
  skewMs: 0,
  pageCapacity: 4,
  seed: 1,
};

/** Unix ms of the scenario's time 0. */
export const EPOCH_MS = 1_733_000_000_000;

interface Make {
  readonly at: number;
  readonly node: NodeName;
}

export const SCRIPTS: Record<ScenarioName, readonly Make[]> = {
  steady: Array.from({ length: 12 }, (_, index) => ({
    at: 10 + index * 2,
    node: NODES[index % 3]!,
  })),
  burst: [
    { at: 10, node: "n1" },
    { at: 10, node: "n1" },
    { at: 10, node: "n1" },
    { at: 12, node: "n2" },
    { at: 14, node: "n3" },
    { at: 16, node: "n1" },
    { at: 16, node: "n1" },
    { at: 16, node: "n1" },
    { at: 18, node: "n2" },
    { at: 20, node: "n3" },
    { at: 22, node: "n2" },
    { at: 24, node: "n3" },
  ],
};

export interface MadeId {
  /** 1 for the first id made, 2 for the next, and so on. */
  readonly order: number;
  readonly node: NodeName;
  /** True time in ms. */
  readonly at: number;
  /** The id as text; sorting the text sorts the ids. */
  readonly key: string;
}

export interface Trace {
  readonly params: Params;
  readonly ids: readonly MadeId[];
}

/** Makes the scenario's ids with the scheme. */
export function run(params: Params): Trace {
  const random = createRng(params.seed);
  const clockOf = (node: NodeName, at: number) =>
    EPOCH_MS + at + (node === "n3" ? params.skewMs : 0);
  let now = 0;
  const sources = Object.fromEntries(
    NODES.map((node) => [
      node,
      {
        now: () => clockOf(node, now),
        randomBytes: (length: number) =>
          Uint8Array.from({ length }, () => Math.floor(random() * 256)),
      } satisfies IdSource,
    ]),
  ) as Record<NodeName, IdSource>;
  const generators = Object.fromEntries(
    NODES.map((node) => [node, new UuidV7Generator(sources[node])]),
  ) as Record<NodeName, UuidV7Generator>;

  const ids = SCRIPTS[params.scenario].map((make, index): MadeId => {
    now = make.at;
    const source = sources[make.node];
    const key =
      params.scheme === "sequence"
        ? String(index + 1).padStart(6, "0")
        : params.scheme === "random"
          ? uuidv4(source)
          : params.scheme === "time"
            ? uuidv7(source)
            : generators[make.node].next();
    return { order: index + 1, node: make.node, at: make.at, key };
  });
  return { params, ids };
}

export interface State {
  /** Leaf pages left to right, each with its ids in key order. */
  readonly pages: readonly (readonly MadeId[])[];
  readonly splits: number;
  /** The id made last, if any. */
  readonly last: MadeId | undefined;
}

/** The index after the first `count` ids have been inserted. */
export function stateAt(trace: Trace, count: number): State {
  const capacity = trace.params.pageCapacity;
  const pages: MadeId[][] = [];
  let splits = 0;
  for (const id of trace.ids.slice(0, count)) {
    if (pages.length === 0) {
      pages.push([id]);
      continue;
    }
    let index = 0;
    for (let i = 0; i < pages.length; i++) if (pages[i]![0]!.key <= id.key) index = i;
    const page = pages[index]!;
    const at = page.findIndex((other) => other.key > id.key);
    const position = at === -1 ? page.length : at;
    if (page.length < capacity) {
      page.splice(position, 0, id);
      continue;
    }
    splits += 1;
    if (index === pages.length - 1 && position === page.length) {
      pages.push([id]);
      continue;
    }
    page.splice(position, 0, id);
    const half = Math.ceil(page.length / 2);
    pages.splice(index + 1, 0, page.splice(half));
  }
  return { pages, splits, last: count > 0 ? trace.ids[count - 1] : undefined };
}

/** Ids that sort before an id made earlier: they jumped ahead of the creation order. */
export function outOfOrder(state: State): ReadonlySet<number> {
  const sorted = state.pages.flat();
  const out = new Set<number>();
  let smallestAfter = Number.POSITIVE_INFINITY;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const id = sorted[i]!;
    if (smallestAfter < id.order) out.add(id.order);
    smallestAfter = Math.min(smallestAfter, id.order);
  }
  return out;
}

/** Share of slots used, in percent, rounded. */
export function fillPercent(state: State, capacity: number): number {
  const used = state.pages.reduce((sum, page) => sum + page.length, 0);
  return state.pages.length === 0 ? 0 : Math.round((used / (state.pages.length * capacity)) * 100);
}

/** Whether the scheme promises creation order, so ids out of order count as a problem. */
export function promisesOrder(scheme: Scheme): boolean {
  return scheme !== "random";
}

/** Loop time per inserted id, and the hold at the end, in ms. */
export const STEP_MS = 480;
export const HOLD_MS = 2_600;

export const THUMBNAIL_PARAMS = {
  random: { ...DEFAULT_PARAMS, scheme: "random" },
  time: DEFAULT_PARAMS,
} as const satisfies Record<string, Params>;

export const THUMBNAIL_SCENARIO = {
  ids: 12,
  stepMs: 420,
  holdMs: 2_200,
  get periodMs() {
    return this.ids * this.stepMs + this.holdMs;
  },
  /** Reduced motion: every id inserted. */
  get stillAtMs() {
    return this.ids * this.stepMs;
  },
};
