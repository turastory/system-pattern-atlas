import {
  closedLoop,
  correctForOmission,
  fromIntended,
  fromSend,
  openLoop,
  percentile,
  type LoadModel,
  type Sample,
} from "@/snippets/coordinated-omission/omission";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: two load generators offer the same 100 requests/s to a service that answers in 2 ms;
 *   the top one is a closed loop, the bottom one an open loop.
 * - Event: the service pauses for 300 ms.
 * - Notice: the closed loop records two tall bars and goes quiet; the open loop keeps sending,
 *   so every request due in the pause shows up as a bar, a slope from 300 ms down to 2 ms.
 */

/**
 * What load generators record from one service that pauses. The rules live in the TypeScript
 * example (omission.ts): the service answers after `serviceMs`, or after the pause a request
 * runs into; a closed loop sends only after the previous answer; an open loop sends on schedule.
 * Each row of a scene is one way of measuring, drawn as one bar per recorded latency at the time
 * the request was sent (closed loop) or due (open loop).
 * Numbers this model produces are about the model, not about any real system.
 */

/** 100 requests/s for 6 s, 2 ms answers, one 300 ms pause: paused 5% of the time. */
export const MODEL: LoadModel = {
  rate: 100,
  durationMs: 6000,
  serviceMs: 2,
  stalls: [{ fromMs: 3000, toMs: 3300 }],
};

/** Closed loops in the model, each paced at one request per WORKERS / rate seconds. */
export const WORKERS = 2;
/** Send slots of the pooled open loop. */
export const SLOTS = 2;
/** The pacing interval of one closed loop, the expected interval for the correction. */
export const EXPECTED_INTERVAL_MS = (1000 * WORKERS) / MODEL.rate;
/** A recorded latency above this counts as slow. */
export const SLOW_MS = 50;

export type RowKind = "steady" | "closed" | "open" | "poolSend" | "poolIntended" | "corrected";

export interface Bar {
  /** Where the bar stands: when the request was sent (closed loop) or due (open loop). */
  readonly atMs: number;
  readonly latencyMs: number;
  /** When the generator learns the latency: the answer. */
  readonly doneMs: number;
  /** Added afterwards by the correction, not measured. */
  readonly isSynthetic: boolean;
}

export interface Row {
  readonly kind: RowKind;
  readonly bars: readonly Bar[];
}

const measured = (
  samples: readonly Sample[],
  latency: (sample: Sample) => number,
  at: "sent" | "due",
) =>
  samples.map((sample) => ({
    atMs: at === "sent" ? sample.sentMs : sample.intendedMs,
    latencyMs: latency(sample),
    doneMs: sample.doneMs,
    isSynthetic: false,
  }));

/**
 * The correction's extra values, placed where the stalled loop would have sent them: the k-th
 * value (latency - k * interval) at sent + k * interval, available once the run is over.
 */
function synthetic(bars: readonly Bar[], intervalMs: number, endMs: number): Bar[] {
  return bars.flatMap((bar) => {
    const extra = correctForOmission([bar.latencyMs], intervalMs).slice(1);
    return extra.map((latencyMs, index) => ({
      atMs: bar.atMs + (index + 1) * intervalMs,
      latencyMs,
      doneMs: endMs,
      isSynthetic: true,
    }));
  });
}

export function row(kind: RowKind, model: LoadModel = MODEL): Row {
  switch (kind) {
    case "steady":
      return {
        kind,
        bars: measured(closedLoop({ ...model, stalls: [] }, WORKERS), fromSend, "sent"),
      };
    case "closed":
      return { kind, bars: measured(closedLoop(model, WORKERS), fromSend, "sent") };
    case "open":
      return { kind, bars: measured(openLoop(model), fromIntended, "due") };
    case "poolSend":
      return { kind, bars: measured(openLoop(model, SLOTS), fromSend, "sent") };
    case "poolIntended":
      return { kind, bars: measured(openLoop(model, SLOTS), fromIntended, "due") };
    case "corrected": {
      const raw = measured(closedLoop(model, WORKERS), fromSend, "sent");
      const end = Math.max(...raw.map((bar) => bar.doneMs));
      return { kind, bars: [...raw, ...synthetic(raw, EXPECTED_INTERVAL_MS, end)] };
    }
  }
}

export interface RowStats {
  readonly count: number;
  readonly p99Ms: number;
  readonly slow: number;
}

/** Count, p99 and slow bars among the bars known by `ms` (all when omitted). */
export function rowStats(source: Row, ms = Infinity): RowStats | null {
  const known = source.bars.filter((bar) => bar.doneMs <= ms).map((bar) => bar.latencyMs);
  if (known.length === 0) return null;
  return {
    count: known.length,
    p99Ms: percentile(known, 0.99),
    slow: known.filter((value) => value > SLOW_MS).length,
  };
}

/** When the last bar of the rows is known. */
export function rowsEndMs(rows: readonly Row[]): number {
  return Math.max(...rows.flatMap((item) => item.bars.map((bar) => bar.doneMs)));
}

export const THUMBNAIL_SCENARIO = {
  rows: ["closed", "open"] as const satisfies readonly RowKind[],
  /** Shown when motion is reduced: the end of the run, both rows complete. */
  stillAtMs: MODEL.durationMs + 400,
} as const;
