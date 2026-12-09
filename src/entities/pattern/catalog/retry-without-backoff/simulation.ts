/**
 * Retries without backoff, replayed with the site snippet's model (snippets/retry-without-backoff/
 * retry.ts, the same as the Go model the recorded runs used). Every scene is one or two recorded
 * runs drawn window by window: attempts per second on a log scale against the server's capacity,
 * and requests completed per second.
 *
 * Thumbnail scenario (stage.ts THUMB_ATTEMPTS, the first 6 s of runs "now" and "jitter"):
 * - Two strips of bars share a time axis with a one-second outage marked from 1 s.
 * - Top: clients that retry right away; attempts jump two orders of magnitude and stay up after
 *   the outage ends.
 * - Bottom: backoff with jitter; attempts rise a little and fall back to the baseline.
 */
import {
  RECORDED,
  type RunName,
} from "@/entities/pattern/catalog/retry-without-backoff/recordedRuns";
import { AXIS_MS } from "@/entities/pattern/catalog/retry-without-backoff/stage";
import {
  BASE,
  type Config,
  type Policy,
  type Report,
  RETRY_FIXED,
  RETRY_JITTER,
  RETRY_NOW,
  RETRY_QUOTA,
  run,
} from "@/snippets/retry-without-backoff/retry";

const outage = ([outageStartMs, outageEndMs]: readonly [number, number]): Config => ({
  ...BASE,
  outageStartMs,
  outageEndMs,
});

const POLICY: Record<RunName, Policy> = {
  blip: RETRY_NOW,
  now: RETRY_NOW,
  fixed: RETRY_FIXED,
  jitter: RETRY_JITTER,
  longJitter: RETRY_JITTER,
  longQuota: RETRY_QUOTA,
};

const cache = new Map<RunName, Report>();

/** Replays a recorded run with the TypeScript snippet. */
export function replay(name: RunName): Report {
  let report = cache.get(name);
  if (!report) {
    report = run(outage(RECORDED.runs[name].outageMs), POLICY[name]);
    cache.set(name, report);
  }
  return report;
}

export type SceneId = "blip" | "now" | "fixed" | "jitter" | "long";

/** The runs each scene draws, top to bottom. */
export const SCENE_RUNS: Record<SceneId, readonly RunName[]> = {
  blip: ["blip"],
  now: ["now"],
  fixed: ["fixed"],
  jitter: ["jitter"],
  long: ["longJitter", "longQuota"],
};

export { AXIS_MS };

/** Attempts and completions per second in each window of a run, up to AXIS_MS. */
export function perSecond(name: RunName): readonly {
  readonly startMs: number;
  readonly attempts: number;
  readonly successes: number;
}[] {
  const { windowMs } = RECORDED.config;
  return replay(name)
    .windows.filter((w) => w.startMs < AXIS_MS)
    .map((w) => ({
      startMs: w.startMs,
      attempts: (w.attempts * 1000) / windowMs,
      successes: (w.successes * 1000) / windowMs,
    }));
}

/** Scene loop: time sweeps over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_400, holdMs: 2_600 } as const;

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
