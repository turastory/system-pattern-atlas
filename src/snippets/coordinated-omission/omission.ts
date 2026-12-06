/**
 * Coordinated omission: what a load generator records when the service pauses.
 *
 * - A closed loop sends the next request only after the previous response. During a pause each
 *   loop has one request in flight and sends nothing else, so the pause leaves one slow sample
 *   per loop and the requests that would have been sent meanwhile are never measured.
 * - An open loop sends on a fixed schedule whatever the responses do and measures each request
 *   from the time it was meant to be sent (wrk2, YCSB `measurement.interval=intended`).
 * - `correctForOmission` repairs closed-loop samples afterwards with HdrHistogram's
 *   recordValueWithExpectedInterval rule.
 *
 * The functions run against a model service (`respond`), so the same code drives the page's
 * scenes and can be checked without a network.
 */

/** A pause of the whole service, from `fromMs` to `toMs`. */
export interface Stall {
  readonly fromMs: number;
  readonly toMs: number;
}

/** When a request sent at `sentMs` is answered: after `serviceMs`, or after the pause it hits. */
export function respond(sentMs: number, serviceMs: number, stalls: readonly Stall[]): number {
  const stall = stalls.find((item) => sentMs >= item.fromMs && sentMs < item.toMs);
  return (stall ? stall.toMs : sentMs) + serviceMs;
}

export interface Sample {
  /** When the schedule meant the request to go out. */
  readonly intendedMs: number;
  readonly sentMs: number;
  readonly doneMs: number;
}

/** Latency as the generator records it: from the actual send, or from the intended send. */
export const fromSend = (sample: Sample) => sample.doneMs - sample.sentMs;
export const fromIntended = (sample: Sample) => sample.doneMs - sample.intendedMs;

export interface LoadModel {
  /** Requests per second the test means to offer. */
  readonly rate: number;
  readonly durationMs: number;
  readonly serviceMs: number;
  readonly stalls: readonly Stall[];
}

/**
 * `workers` closed loops, each paced at one request per `workers / rate` seconds. A loop that
 * falls behind sends at once and keeps its pace from there; missed send times are skipped.
 */
export function closedLoop(model: LoadModel, workers: number): Sample[] {
  const intervalMs = (1000 * workers) / model.rate;
  const samples: Sample[] = [];
  for (let worker = 0; worker < workers; worker += 1) {
    let next = (intervalMs * worker) / workers;
    let free = 0;
    while (next < model.durationMs) {
      const sentMs = Math.max(next, free);
      const doneMs = respond(sentMs, model.serviceMs, model.stalls);
      samples.push({ intendedMs: sentMs, sentMs, doneMs });
      free = doneMs;
      next = Math.max(next + intervalMs, doneMs);
    }
  }
  return samples.sort((a, b) => a.sentMs - b.sentMs);
}

/**
 * Request i is due at i / rate. With `slots`, a due request first waits for one of that many
 * send slots (a fixed connection pool); without, every request goes out on time.
 */
export function openLoop(model: LoadModel, slots?: number): Sample[] {
  const intervalMs = 1000 / model.rate;
  const total = Math.floor((model.durationMs * model.rate) / 1000);
  const freeAt = slots ? Array.from({ length: slots }, () => 0) : null;
  const samples: Sample[] = [];
  for (let i = 0; i < total; i += 1) {
    const intendedMs = i * intervalMs;
    let sentMs = intendedMs;
    let slot = -1;
    if (freeAt) {
      slot = freeAt.indexOf(Math.min(...freeAt));
      sentMs = Math.max(intendedMs, freeAt[slot]!);
    }
    const doneMs = respond(sentMs, model.serviceMs, model.stalls);
    if (freeAt) freeAt[slot] = doneMs;
    samples.push({ intendedMs, sentMs, doneMs });
  }
  return samples;
}

/**
 * HdrHistogram's correction: for a value above the expected interval, also record value -
 * interval, value - 2 * interval, ... while it stays at or above the interval. These stand for
 * the requests the stalled loop would have sent.
 */
export function correctForOmission(
  values: readonly number[],
  expectedIntervalMs: number,
): number[] {
  const out = [...values];
  for (const value of values)
    for (
      let missing = value - expectedIntervalMs;
      missing >= expectedIntervalMs;
      missing -= expectedIntervalMs
    )
      out.push(missing);
  return out;
}

/** Nearest-rank percentile (0 < q <= 1). */
export function percentile(values: readonly number[], q: number): number {
  if (values.length === 0) throw new Error("no samples");
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(Math.max(Math.ceil(q * sorted.length) - 1, 0), sorted.length - 1)]!;
}
