/**
 * The fallacies of distributed computing over the site snippet's fake network (fallacies.ts).
 * The text quotes the recorded runs (recordedRuns.ts: 1,000 calls each, replayed here with the
 * TypeScript snippet); the scenes draw five calls each, whose message fates are scripted so every
 * scene shows its point. The client logic in both is the snippet's `call`.
 *
 * Thumbnail scenario (stage.ts THUMB_CALLS):
 * - Five charge calls drawn as timelines, client request then server reply.
 * - Call 3 loses its request and call 5 loses its reply; the naive client keeps waiting on both.
 * - The viewer should notice that a lost message turns into a call that never ends.
 */
import {
  RECORDED,
  type LinkName,
  type RunName,
} from "@/entities/pattern/catalog/fallacies-distributed/recordedRuns";
import { createRng } from "@/shared/sim/rng";
import {
  call,
  type CallResult,
  fetchMs,
  NAIVE,
  Network,
  type Policy,
  type Report,
  run,
  Server,
} from "@/snippets/fallacies-distributed/fallacies";

export type SceneId = "assume" | "naive" | "retry" | "idempotent" | "latency";

/** The careful client of the recorded runs: timeout per attempt, retries, deadline. */
export const CAREFUL: Policy = { ...RECORDED.policy, useIdempotencyKey: false };

const POLICY: Record<RunName, Policy> = {
  assume: NAIVE,
  naive: NAIVE,
  retry: CAREFUL,
  idempotent: { ...CAREFUL, useIdempotencyKey: true },
};

/** Replays a recorded run with the TypeScript snippet. */
export function replayRun(name: RunName): Report {
  const { oneWayMs, jitterMs } = RECORDED.network;
  const net = new Network(
    { lossRate: RECORDED.runs[name].loss, oneWayMs, jitterMs, bytesPerMs: 0 },
    createRng(RECORDED.seed),
  );
  return run(net, POLICY[name], RECORDED.calls);
}

export const FETCHES = [
  { name: "chatty", calls: 100, perCall: 1 },
  { name: "batch", calls: 1, perCall: 100 },
  { name: "all", calls: 1, perCall: 10_000 },
] as const;
export type FetchName = (typeof FETCHES)[number]["name"];

/** Replays a recorded fetch run with the TypeScript snippet. */
export function replayFetch(link: LinkName, fetch: FetchName): number {
  const { oneWayMs, bytesPerMs } = RECORDED.fetch[link];
  const f = FETCHES.find((item) => item.name === fetch)!;
  const net = new Network({ lossRate: 0, oneWayMs, jitterMs: 0, bytesPerMs }, createRng(1));
  return fetchMs(net, f.calls, f.perCall, RECORDED.fetch.itemBytes);
}

/** Fate of each message of a call, in order: true arrives, false is lost. */
type Fate = readonly boolean[];
const OK: Fate = [true, true];
const REQUEST_LOST: Fate = [false];
const REPLY_LOST: Fate = [true, false];

/** Messages of the five scene calls, and the client each scene runs. */
const SCENES: Record<Exclude<SceneId, "latency">, { policy: Policy; fates: readonly Fate[] }> = {
  assume: { policy: NAIVE, fates: [OK, OK, OK, OK, OK] },
  naive: { policy: NAIVE, fates: [OK, OK, REQUEST_LOST, OK, REPLY_LOST] },
  retry: {
    policy: CAREFUL,
    fates: [OK, OK, [...REQUEST_LOST, ...OK], OK, [...REPLY_LOST, ...OK]],
  },
  idempotent: {
    policy: { ...CAREFUL, useIdempotencyKey: true },
    fates: [OK, OK, [...REQUEST_LOST, ...OK], OK, [...REPLY_LOST, ...OK]],
  },
};

/**
 * A generator that answers the network's draws from a script: for each message a loss draw (0.9
 * arrives, 0.1 is lost at loss rate 0.5) and then a jitter draw from mulberry32.
 */
function scripted(fates: readonly Fate[]): () => number {
  const jitter = createRng(5);
  const draws = fates.flat().flatMap((arrives) => [arrives ? 0.9 : 0.1, jitter()]);
  let next = 0;
  return () => draws[next++] ?? 0.9;
}

/** The five calls a scene draws, run through the snippet's `call`. */
export function sceneCalls(scene: Exclude<SceneId, "latency">): readonly CallResult[] {
  const { policy, fates } = SCENES[scene];
  const { oneWayMs, jitterMs } = RECORDED.network;
  const net = new Network({ lossRate: 0.5, oneWayMs, jitterMs, bytesPerMs: 0 }, scripted(fates));
  const srv = new Server();
  return fates.map((_, id) => call(net, srv, policy, id));
}

export interface SceneTally {
  readonly ok: number;
  readonly waiting: number;
  readonly charges: number;
}

export const tally = (calls: readonly CallResult[]): SceneTally => ({
  ok: calls.filter((c) => c.outcome === "ok").length,
  waiting: calls.filter((c) => c.outcome === "hung").length,
  charges: calls.reduce((sum, c) => sum + c.charged, 0),
});

/** The scenes' time axis, in virtual milliseconds. */
export const AXIS_MS = 300;

/** Scene loop: time sweeps over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_200, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_800,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end frame. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
