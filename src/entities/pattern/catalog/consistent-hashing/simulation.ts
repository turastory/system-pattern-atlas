/**
 * Consistent hashing as recorded runs (research/verify/consistent-hashing, copied to
 * recordedRuns.ts). Local runs on one machine: the model cases ran snippets/consistent-hashing/
 * ring.ts in Node 24 with 100,000 keys; the nginx cases sent 10,000 keys through nginx 1.30
 * (nginx:stable-alpine in Docker) started with the snippet's nginx.conf.
 * - ch/modulo-4to5, ch/ring-vV-4to5, ch/jump-4to5: keys that changed node when node-4 joined.
 * - ch/ring-vV-remove: where node-1's keys went when it left a five-node ring.
 * - ch/spread-*: keys per node over ten nodes, by points per node, and with jump hash.
 * - ch/bounded-*: 10,000 requests with Zipf weights over 1,000 keys, plain ring and bounded loads.
 * - ch/nginx-*-4to5: `hash $arg_key` and `hash $arg_key consistent`, four servers then five.
 *
 * The ring drawings (stage.ts ringSample, in scenes and the thumbnail) run ring.ts live on 48 keys,
 * so what they show is what the snippet does; the numbers in text come from the recorded runs.
 *
 * Thumbnail scenario (ringSample with one point per node):
 * - Four grey node points sit on a ring with 48 key ticks.
 * - A fifth node point (blue) appears; only the ticks on the arc just before it turn amber.
 * - The viewer should notice the rest of the ring keeps its keys.
 */
import { RECORDED } from "@/entities/pattern/catalog/consistent-hashing/recordedRuns";

export type SceneId = "modulo" | "ring" | "vnodes" | "jump" | "bounded";

/** The value of `metric` in `run`. */
export function recorded(run: string, metric: string): string {
  const found = RECORDED.rows.find((row) => row.run === run && row.metric === metric);
  if (!found) throw new Error(`no recorded row ${run} ${metric}`);
  return found.value;
}
export const num = (run: string, metric: string) => Number(recorded(run, metric));
export const list = (run: string, metric: string) => recorded(run, metric).split(",").map(Number);

export const KEYS = 100_000;
export const NGINX_KEYS = 10_000;

/** Fraction of keys that changed node when a fifth node joined, by method. */
export const MOVED = {
  modulo: num("ch/modulo-4to5", "moved_fraction"),
  nginxHash: num("ch/nginx-hash-4to5", "moved_fraction"),
  ringV1: num("ch/ring-v1-4to5", "moved_fraction"),
  ringV100: num("ch/ring-v100-4to5", "moved_fraction"),
  nginxConsistent: num("ch/nginx-consistent-4to5", "moved_fraction"),
  jump: num("ch/jump-4to5", "moved_fraction"),
} as const;

/** Keys node-4 took from node-0..3 on the ring with one point per node. */
export const RING_V1_FROM = list("ch/ring-v1-4to5", "moved_from");

export const VNODES = [1, 10, 100, 1000] as const;

export interface SpreadRun {
  readonly label: string;
  readonly maxOverMean: number;
  readonly minOverMean: number;
  readonly points: number;
}

export const SPREAD: readonly SpreadRun[] = [
  ...VNODES.map((v) => `ch/spread-v${v}`),
  "ch/spread-jump",
].map((run) => ({
  label: run.slice("ch/spread-".length),
  maxOverMean: num(run, "max_over_mean"),
  minOverMean: num(run, "min_over_mean"),
  points: num(run, "ring_points"),
}));

/** node-1 leaving a five-node ring: how many of its keys each remaining node took. */
export const REMOVAL = [1, 100].map((v) => ({
  vnodes: v,
  removed: num(`ch/ring-v${v}-remove`, "removed_keys"),
  movedTo: list(`ch/ring-v${v}-remove`, "moved_to"),
}));

export const BOUNDED = {
  plain: list("ch/bounded-plain", "load"),
  plainMaxOverMean: num("ch/bounded-plain", "max_over_mean"),
  bounded: list("ch/bounded-1.25", "load"),
  boundedMaxOverMean: num("ch/bounded-1.25", "max_over_mean"),
  capacity: num("ch/bounded-1.25", "capacity"),
  displaced: num("ch/bounded-1.25", "displaced"),
  topKeyRequests: num("ch/bounded-plain", "top_key_requests"),
} as const;

/** Scene loop: the run plays over `playMs`, then holds the end. */
export const SCENE_TIMING = { playMs: 4_400, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, node-4 on the ring and its keys moved. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
