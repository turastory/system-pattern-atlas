/**
 * A fixed pool of request threads on a virtual clock, serving requests that each need a little
 * CPU and one long I/O call. `blocking` keeps the thread for the whole request, as synchronous
 * I/O does in a thread-per-request server (a servlet container's worker pool, the ASP.NET pool);
 * `async` gives the thread back while the I/O is in flight and needs one again to finish. Requests
 * arrive as a Poisson stream from a fixed seed, so every run with the same options is identical.
 * The story's numbers come from this model, not from a real server.
 */

export type IoMode = "blocking" | "async";

export interface PoolOptions {
  /** Request threads, like server.tomcat.threads.max in application.properties. */
  readonly threadsMax: number;
  readonly mode: IoMode;
  /** Mean arrivals per second. */
  readonly ratePerSec: number;
  /** Arrivals stop after this long; the run continues until every request is done. */
  readonly durationMs: number;
  /** CPU work per request, half before the I/O call and half after it. */
  readonly cpuMs: number;
  /** Length of the I/O call. */
  readonly ioMs: number;
  /** A caller gives up after this long; the server still finishes the request. */
  readonly clientTimeoutMs: number;
  readonly seed: number;
  /** Width of the samples in `timeline`. */
  readonly sampleMs?: number;
}

export interface PoolSample {
  readonly atMs: number;
  /** Requests waiting for a thread at the end of the sample. */
  readonly queued: number;
  /** Threads held at the end of the sample. */
  readonly busy: number;
}

export interface PoolReport {
  readonly arrived: number;
  /** Requests answered before the caller gave up. */
  readonly answered: number;
  /** Requests the caller gave up on (the server finished them later). */
  readonly timedOut: number;
  readonly p50Ms: number;
  readonly p99Ms: number;
  readonly maxQueued: number;
  /** Mean threads held while requests were arriving. */
  readonly meanBusy: number;
  readonly peakBusy: number;
  /** Answered requests divided by the arrival window, per second. */
  readonly answeredPerSec: number;
  readonly timeline: readonly PoolSample[];
}

/** mulberry32: a small seeded generator, uniform in [0, 1). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

interface Task {
  readonly id: number;
  /** 0: first CPU half (and the I/O when blocking), 1: second half after async I/O. */
  readonly part: 0 | 1;
}

type Event =
  | { readonly at: number; readonly kind: "arrive"; readonly id: number }
  | { readonly at: number; readonly kind: "free"; readonly task: Task }
  | { readonly at: number; readonly kind: "io-done"; readonly id: number };

/** Runs the pool and reports what callers saw. */
export function runPool(options: PoolOptions): PoolReport {
  const { threadsMax, mode, ratePerSec, durationMs, cpuMs, ioMs, clientTimeoutMs } = options;
  const sampleMs = options.sampleMs ?? 1_000;
  const next = random(options.seed);
  const half = cpuMs / 2;

  const events: Event[] = [];
  const push = (event: Event) => {
    // Sorted insert, ties in insertion order, so the run never depends on sort stability.
    let at = events.length;
    while (at > 0 && events[at - 1]!.at > event.at) at -= 1;
    events.splice(at, 0, event);
  };

  const arrivedAt: number[] = [];
  for (let t = -Math.log(1 - next()) * (1_000 / ratePerSec); t < durationMs;) {
    arrivedAt.push(t);
    t += -Math.log(1 - next()) * (1_000 / ratePerSec);
  }
  // Arrivals are pushed lazily, one ahead, to keep the event list short.
  let nextArrival = 0;
  const pushArrival = () => {
    if (nextArrival < arrivedAt.length)
      push({ at: arrivedAt[nextArrival]!, kind: "arrive", id: nextArrival++ });
  };
  pushArrival();

  const queue: Task[] = [];
  let busy = 0;
  let busyArea = 0;
  let lastAt = 0;
  let peakBusy = 0;
  let maxQueued = 0;
  const latency: number[] = [];
  const timeline: PoolSample[] = [];
  let nextSample = sampleMs;

  const start = (task: Task, now: number) => {
    busy += 1;
    peakBusy = Math.max(peakBusy, busy);
    const hold = task.part === 1 ? half : mode === "blocking" ? cpuMs + ioMs : half;
    push({ at: now + hold, kind: "free", task });
  };
  const offer = (task: Task, now: number) => {
    if (busy < threadsMax) start(task, now);
    else {
      queue.push(task);
      maxQueued = Math.max(maxQueued, queue.length);
    }
  };

  while (events.length > 0) {
    const event = events.shift()!;
    while (nextSample <= event.at && nextSample <= durationMs) {
      timeline.push({ atMs: nextSample, queued: queue.length, busy });
      nextSample += sampleMs;
    }
    const until = Math.min(event.at, durationMs);
    if (until > lastAt) busyArea += busy * (until - lastAt);
    lastAt = Math.max(lastAt, until);
    if (event.kind === "arrive") {
      pushArrival();
      offer({ id: event.id, part: 0 }, event.at);
      continue;
    }
    if (event.kind === "io-done") {
      offer({ id: event.id, part: 1 }, event.at);
      continue;
    }
    busy -= 1;
    const { task } = event;
    const isDone = mode === "blocking" || task.part === 1;
    if (isDone) latency.push(event.at - arrivedAt[task.id]!);
    else push({ at: event.at + ioMs, kind: "io-done", id: task.id });
    const waiting = queue.shift();
    if (waiting) start(waiting, event.at);
  }
  while (nextSample <= durationMs) {
    timeline.push({ atMs: nextSample, queued: queue.length, busy });
    nextSample += sampleMs;
  }

  const sorted = latency.toSorted((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const answered = latency.filter((ms) => ms <= clientTimeoutMs).length;
  return {
    arrived: arrivedAt.length,
    answered,
    timedOut: latency.length - answered,
    p50Ms: at(0.5),
    p99Ms: at(0.99),
    maxQueued,
    meanBusy: busyArea / durationMs,
    peakBusy,
    answeredPerSec: (answered / durationMs) * 1_000,
    timeline,
  };
}
