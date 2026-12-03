import type { COPY } from "@/entities/pattern/catalog/leaky-bucket/copy";
import type { LeakyBucketRun } from "@/entities/pattern/catalog/leaky-bucket/simulation";
import { sendRateAt, type Schedule } from "@/entities/pattern/catalog/token-bucket/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)[keyof typeof COPY];

/** How much decision history a track shows. */
export const SPAN_MS = 3000;

export interface Mark {
  readonly id: number;
  /** Ms since it went ahead (taken) or was rejected. */
  readonly age: number;
  readonly allowed: boolean;
}

/** What moves along a row's track at `now`: requests that went ahead on top, rejections below. */
export function marks(run: LeakyBucketRun, now: number, spanMs = SPAN_MS): Mark[] {
  const out: Mark[] = [];
  for (const a of run.arrivals) {
    const at = a.allowed ? a.startAt : a.at;
    if (at > now || at <= now - spanMs) continue;
    out.push({ id: a.id, age: now - at, allowed: a.allowed });
  }
  return out;
}

/** Cells drawn for a row and how many are filled. */
export function level(
  run: LeakyBucketRun,
  now: number,
): { slots: number; value: number; full: boolean } {
  const { algorithm, burst } = run.params;
  const value = run.levelAt(now);
  if (algorithm === "queue") return { slots: burst, value, full: value >= burst };
  if (algorithm === "token") return { slots: burst + 1, value, full: value < 1 };
  // Meter, GCRA and nginx: a request is turned away while the drained level is over burst.
  return { slots: burst + 1, value, full: value > burst };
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
