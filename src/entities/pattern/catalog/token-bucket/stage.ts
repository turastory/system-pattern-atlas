import type { COPY } from "@/entities/pattern/catalog/token-bucket/copy";
import {
  sendRateAt,
  type Schedule,
  type TokenBucketRun,
} from "@/entities/pattern/catalog/token-bucket/simulation";
import type { BucketScene } from "@/entities/pattern/catalog/token-bucket/story";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)[keyof typeof COPY];

/** How much decision history a track shows. */
export const SPAN_MS = 3000;

export interface Mark {
  readonly id: number;
  /** Ms since it went ahead (passed) or was rejected. */
  readonly age: number;
  readonly allowed: boolean;
}

/** What moves along a row's track at `now`: passed requests on top, 429s below. */
export function marks(run: TokenBucketRun, now: number, spanMs = SPAN_MS): Mark[] {
  const out: Mark[] = [];
  for (const a of run.arrivals) {
    const at = a.allowed ? a.startAt : a.at;
    if (at > now || at <= now - spanMs) continue;
    out.push({ id: a.id, age: now - at, allowed: a.allowed });
  }
  return out;
}

/** Tokens shown in the bucket: never below zero, even while reservations wait. */
export function shownTokens(run: TokenBucketRun, now: number): number {
  return Math.max(0, run.tokensAt(now));
}

/** The bucket is empty: less than one token. */
export function empty(run: TokenBucketRun, now: number): boolean {
  return run.tokensAt(now) < 1;
}

/** Requests that went ahead in the last second. */
export function passedLastSecond(run: TokenBucketRun, now: number): number {
  return run.started(now - 999, now + 1).length;
}

/** Fill boundaries (ages) in the track's span, for a bucket filled on a timer. */
export function fillAges(run: TokenBucketRun, now: number, spanMs = SPAN_MS): number[] {
  const interval = run.params.bucket.fillIntervalMs;
  if (interval === undefined) return [];
  const ages: number[] = [];
  for (let t = Math.floor(now / interval) * interval; t > now - spanMs && t > 0; t -= interval) {
    ages.push(now - t);
  }
  return ages;
}

/** What the client is doing at `ms`. */
export function caption(copy: Copy, schedule: Schedule, ms: number): string {
  const burst = schedule.bursts.find(
    (b) => ms >= b.atMs && ms <= b.atMs + Math.max(200, (b.count - 1) * b.gapMs),
  );
  if (burst) return copy.burst(burst.count);
  const rps = sendRateAt(schedule, ms);
  return rps > 0 ? copy.sending(rps) : copy.idle;
}

/** The ending line of a scene. */
export function outcome(copy: Copy, scene: BucketScene, runs: readonly TokenBucketRun[]): string {
  const { kind, fromMs, toMs } = scene.outcome;
  const parts = scene.rows.map((row, index) => {
    const run = runs[index];
    if (!run) return "";
    const name = copy.short[row.label];
    if (kind === "spread") {
      const started = run.started(fromMs, toMs);
      const span = (started.at(-1)?.startAt ?? 0) - (started[0]?.startAt ?? 0);
      return copy.spread(name, started.length, span);
    }
    const { sent, allowed } = run.tally(fromMs, toMs);
    return copy.tally(name, allowed, sent);
  });
  const line = copy.passed(parts.join(", "));
  if (kind !== "wait") return line;
  const longest = Math.max(...runs.map((run) => run.maxWait()));
  return `${line}, ${copy.maxWait(longest)}`;
}
