/**
 * One shopping cart key, written by clients through store nodes and versioned by the snippet's
 * vector clocks (vectorClock.ts). Each step happens at a fixed time; a write carries the context
 * its client read earlier (`from`), so two clients that read the same version write concurrently.
 *
 * - descend: Alice writes milk through r1; Bob reads it and writes milk,bread through r2. The new
 *   clock covers the old one, so the old version is replaced.
 * - concurrent: Alice and Bob both read milk; Alice writes milk,eggs through r1 and Bob
 *   milk,bread through r2. Neither clock covers the other, so both stay as siblings. With
 *   `merge`, Carol then reads both and writes milk,eggs,bread, which covers both.
 * - lww: the concurrent writes, kept by timestamp instead: the later write replaces the other.
 * - truncate: v1, v2, v3 are written in a chain through n1, n2, n3, and a lagging replica that
 *   only has v1 receives v3. With `maxEntries` the clock of v3 has lost n1's entry, so the
 *   lagging replica keeps v1 next to v3 as if they were concurrent.
 *
 * Thumbnail scenario (concurrent, merge):
 * - Alice's and Bob's carts arrive with clocks r1:2 and r1:1 r2:1, and the store keeps both.
 * - Carol's merged cart arrives with r1:3 r2:1 and replaces both.
 * - The store ends with one version that has eggs and bread.
 */
import {
  EMPTY_CONTEXT,
  VersionedStore,
  type ReadResult,
  type Version,
  type VectorClock,
} from "@/snippets/vector-clock/vectorClock";

export type ScenarioName = "descend" | "concurrent" | "lww" | "truncate";

export interface Params {
  readonly scenario: ScenarioName;
  /** concurrent only: Carol reads both siblings and writes the merged cart. */
  readonly merge: boolean;
  /** truncate only: the clock size limit; undefined keeps every entry. */
  readonly maxEntries: number | undefined;
}

export const DEFAULT_PARAMS: Params = {
  scenario: "concurrent",
  merge: true,
  maxEntries: undefined,
};

type StoreName = "store" | "lagging";

type StepScript =
  | {
      readonly at: number;
      readonly kind: "read";
      readonly actor: string;
      /** Name the context is kept under for a later write. */
      readonly save: string;
    }
  | {
      readonly at: number;
      readonly kind: "write";
      readonly actor: string;
      readonly node: string;
      readonly value: string;
      readonly from?: string;
      /** Also deliver the new version to the lagging replica. */
      readonly copyToLagging?: boolean;
    };

const CONCURRENT: readonly StepScript[] = [
  { at: 300, kind: "write", actor: "Alice", node: "r1", value: "milk" },
  { at: 800, kind: "read", actor: "Alice, Bob", save: "seen" },
  { at: 1_400, kind: "write", actor: "Alice", node: "r1", value: "milk,eggs", from: "seen" },
  { at: 2_100, kind: "write", actor: "Bob", node: "r2", value: "milk,bread", from: "seen" },
];

function script(params: Params): {
  readonly endsAt: number;
  readonly steps: readonly StepScript[];
} {
  switch (params.scenario) {
    case "descend":
      return {
        endsAt: 2_200,
        steps: [
          { at: 300, kind: "write", actor: "Alice", node: "r1", value: "milk" },
          { at: 900, kind: "read", actor: "Bob", save: "seen" },
          { at: 1_500, kind: "write", actor: "Bob", node: "r2", value: "milk,bread", from: "seen" },
        ],
      };
    case "concurrent":
      return params.merge
        ? {
            endsAt: 4_200,
            steps: [
              ...CONCURRENT,
              { at: 2_800, kind: "read", actor: "Carol", save: "both" },
              {
                at: 3_500,
                kind: "write",
                actor: "Carol",
                node: "r1",
                value: "milk,eggs,bread",
                from: "both",
              },
            ],
          }
        : { endsAt: 2_800, steps: CONCURRENT };
    case "lww":
      return { endsAt: 2_800, steps: CONCURRENT };
    case "truncate":
      return {
        endsAt: 3_600,
        steps: [
          {
            at: 300,
            kind: "write",
            actor: "Alice",
            node: "n1",
            value: "v1",
            copyToLagging: true,
          },
          { at: 700, kind: "read", actor: "Bob", save: "v1" },
          { at: 1_200, kind: "write", actor: "Bob", node: "n2", value: "v2", from: "v1" },
          { at: 1_600, kind: "read", actor: "Carol", save: "v2" },
          {
            at: 2_100,
            kind: "write",
            actor: "Carol",
            node: "n3",
            value: "v3",
            from: "v2",
            copyToLagging: true,
          },
        ],
      };
  }
}

/** A step as the scene lists it. */
export interface Row {
  readonly at: number;
  readonly kind: "read" | "write";
  readonly actor: string;
  readonly node?: string;
  /** Written value, or the values read. */
  readonly values: readonly string[];
  /** The context the step read or wrote with, and the clock of the new version. */
  readonly context: VectorClock;
  readonly clock?: VectorClock;
  /** Wall-clock time a write was stamped with (lww). */
  readonly timestamp?: number;
}

export interface State {
  readonly rows: readonly Row[];
  /** Versions of the store the scene shows: the lagging replica in truncate, else the store. */
  readonly versions: readonly Version[];
}

export interface Trace {
  readonly params: Params;
  readonly endsAt: number;
  readonly shows: StoreName;
}

export function run(params: Params): Trace {
  return {
    params,
    endsAt: script(params).endsAt,
    shows: params.scenario === "truncate" ? "lagging" : "store",
  };
}

/** Replays the steps up to `now` (ms) through fresh stores. */
export function stateAt(trace: Trace, now: number): State {
  const { params } = trace;
  const stores: Record<StoreName, VersionedStore> = {
    store: new VersionedStore({
      resolve: params.scenario === "lww" ? "last-write-wins" : "siblings",
      maxEntries: params.scenario === "truncate" ? params.maxEntries : undefined,
    }),
    lagging: new VersionedStore({ resolve: "siblings" }),
  };
  const saved = new Map<string, ReadResult>();
  const rows: Row[] = [];
  for (const step of script(params).steps) {
    if (step.at > now) break;
    if (step.kind === "read") {
      const read = stores.store.read();
      saved.set(step.save, read);
      rows.push({
        at: step.at,
        kind: "read",
        actor: step.actor,
        values: read.values,
        context: read.context.clock,
      });
      continue;
    }
    const context = step.from ? saved.get(step.from)!.context : EMPTY_CONTEXT;
    const version = stores.store.write(step.value, context, step.node, step.at);
    if (step.copyToLagging) stores.lagging.receive(version);
    rows.push({
      at: step.at,
      kind: "write",
      actor: step.actor,
      node: step.node,
      values: [step.value],
      context: context.clock,
      clock: version.clock,
      timestamp: step.at,
    });
  }
  return { rows, versions: stores[trace.shows].versions };
}

/** Number of steps a scenario lists, for the scene's height. */
export function stepCount(trace: Trace): number {
  return script(trace.params).steps.length;
}

/** "r1:2 r2:1", entries in node order; "{}" when empty. */
export function clockText(clock: VectorClock): string {
  const entries = Object.entries(clock).toSorted(([a], [b]) => a.localeCompare(b));
  return entries.length === 0 ? "{}" : entries.map(([node, n]) => `${node}:${n}`).join(" ");
}

/** How long the end of a run stays on screen before the loop starts again. */
export const HOLD_MS = 2_400;

export const THUMBNAIL_PARAMS: Params = DEFAULT_PARAMS;

export const THUMBNAIL_SCENARIO = {
  endsAt: 4_200,
  holdMs: 1_800,
  get periodMs() {
    return this.endsAt + this.holdMs;
  },
  /** Reduced motion: the end, with the merged cart only. */
  get stillAtMs() {
    return this.endsAt;
  },
};
