/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded conflict case on PostgreSQL 17.
 * - Start: replica r1 (hot_standby_feedback off, max_standby_streaming_delay 5s) runs a 15 s query
 *   while the primary keeps committing.
 * - Event: the primary deletes half of a table and VACUUMs it; replaying that cleanup would remove
 *   rows the r1 query can still see, so r1 stops replaying.
 * - Notice: replay_lag climbs in a straight line up to the 5 s limit, the query is canceled (red)
 *   and the lag falls back to a few ms.
 */

/**
 * The replication-lag scenes replay recorded runs (research/verify/replication-lag, copied to
 * evidence/verify/replication-lag/*.tsv): nothing here is simulated. This module keeps no imports
 * so research/verify/replication-lag/gen-model.mjs can run it to build recordedRuns.ts.
 *
 * - Every case has its own clock: t is ms from the case start, as recorded.
 * - PostgreSQL samples come from pg_stat_replication on the primary (write_lag, flush_lag,
 *   replay_lag in ms, replay_bytes) and from a standby (now() - pg_last_xact_replay_timestamp()),
 *   every 250 ms. A lag cell is empty when the view showed NULL.
 * - MySQL samples are Seconds_Behind_Source from SHOW REPLICA STATUS on the replica, every 250 ms.
 */

export interface TsvRow {
  readonly [column: string]: string;
}

export interface Sample {
  readonly t: number;
  /** null when the server reported NULL. */
  readonly v: number | null;
}

export interface Series {
  readonly case: string;
  readonly node: string;
  readonly metric: string;
  readonly samples: readonly Sample[];
}

export interface CaseEvent {
  readonly case: string;
  readonly t: number;
  readonly node: string;
  readonly name: string;
  readonly note: string;
}

export interface RecordedSource {
  readonly date: string;
  readonly image: string;
  readonly version: string;
}

export interface RecordedData {
  readonly postgres: RecordedSource;
  readonly mysql: RecordedSource;
  readonly series: readonly Series[];
  readonly events: readonly CaseEvent[];
  /** Single values: settings, commit counts, apply rates, keyed `case/node/metric`. */
  readonly values: Readonly<Record<string, string>>;
}

/** The series the scenes draw; everything else in the TSVs stays in evidence only. */
export const KEPT_SERIES: readonly string[] = [
  "postgresql/steady/r1/write_lag_ms",
  "postgresql/steady/r1/flush_lag_ms",
  "postgresql/steady/r1/replay_lag_ms",
  "postgresql/idle/r1/replay_lag_ms",
  "postgresql/idle/r1/replay_bytes",
  "postgresql/idle/r1/since_last_replay_ms",
  "postgresql/big-tx/r1/replay_lag_ms",
  "postgresql/big-tx/r1/replay_bytes",
  "postgresql/conflict/r1/replay_lag_ms",
  "postgresql/feedback/r2/replay_lag_ms",
  "mysql/big-tx/replica/seconds_behind_source",
  "mysql/workers-1/replica/seconds_behind_source",
  "mysql/workers-4/replica/seconds_behind_source",
  "mysql/workers-16/replica/seconds_behind_source",
];

/** Metrics sampled over time; every other non-event row is a single value. */
const SAMPLED = /^(event|.*_ms|replay_bytes|seconds_behind_source)$/;

const engineOf = (row: TsvRow) => (row.run_id ?? "").split("/")[0] ?? "";
const keyOf = (row: TsvRow) => `${engineOf(row)}/${row.case}/${row.node}/${row.metric}`;
const numberOrNull = (text: string | undefined) =>
  text === undefined || text === "" ? null : Number(text);

/** Builds the recorded model from the two results files, as gen-model.mjs and the test do. */
export function recordedFrom(postgres: readonly TsvRow[], mysql: readonly TsvRow[]): RecordedData {
  const rows = [...postgres, ...mysql];
  const series: Series[] = KEPT_SERIES.map((key) => {
    const [engine, caseName, node, metric] = key.split("/");
    return {
      case: `${engine}/${caseName}`,
      node: node ?? "",
      metric: metric ?? "",
      samples: rows
        .filter((row) => keyOf(row) === key)
        .map((row) => ({ t: Number(row.t_ms), v: numberOrNull(row.value) })),
    };
  });
  const events: CaseEvent[] = rows
    .filter((row) => row.metric === "event")
    .map((row) => ({
      case: `${engineOf(row)}/${row.case}`,
      t: Number(row.t_ms),
      node: row.node ?? "",
      name: row.value ?? "",
      note: row.note ?? "",
    }));
  const values: Record<string, string> = {};
  for (const row of rows)
    if (SAMPLED.test(row.metric ?? "") === false) values[keyOf(row)] = row.value ?? "";
  const source = (first: TsvRow | undefined): RecordedSource => ({
    date: first?.date ?? "",
    image: first?.image ?? "",
    version: first?.server_version ?? "",
  });
  return { postgres: source(postgres[0]), mysql: source(mysql[0]), series, events, values };
}

export function seriesOf(data: RecordedData, key: string): Series {
  const found = data.series.find((item) => `${item.case}/${item.node}/${item.metric}` === key);
  if (!found) throw new Error(`no series ${key}`);
  return found;
}

export function eventsOf(data: RecordedData, caseId: string): readonly CaseEvent[] {
  return data.events.filter((event) => event.case === caseId);
}

export const eventAt = (data: RecordedData, caseId: string, name: string): CaseEvent => {
  const found = eventsOf(data, caseId).find((event) => event.name === name);
  if (!found) throw new Error(`${caseId} has no ${name}`);
  return found;
};

/** The largest value of a series (NULL samples skipped). */
export const peakOf = (series: Series): number =>
  Math.max(...series.samples.map((sample) => sample.v ?? Number.NEGATIVE_INFINITY));

/** The latest sample at or before t, or null before the first one. */
export function sampleAt(series: Series, t: number): Sample | null {
  let found: Sample | null = null;
  for (const sample of series.samples) {
    if (sample.t > t) break;
    found = sample;
  }
  return found;
}

/* ---------- Scenes ---------- */

export type SceneId = "steady" | "idle" | "mysql-big-tx" | "conflict" | "feedback" | "workers";
export const SCENE_IDS: readonly SceneId[] = [
  "steady",
  "idle",
  "mysql-big-tx",
  "conflict",
  "feedback",
  "workers",
];

export type LineTone = "on" | "probe" | "fail" | "idle";

export interface SceneLine {
  readonly key: string;
  /** Shown at the line's right end; the copy file holds the words. */
  readonly label: string;
  readonly tone: LineTone;
  /** Sample times are shifted by this many ms so lines from different cases line up. */
  readonly shiftMs: number;
}

export interface SceneSpec {
  readonly id: SceneId;
  readonly engine: "postgresql" | "mysql";
  /** Recorded case(s) whose events the scene marks. */
  readonly caseId: string;
  readonly lines: readonly SceneLine[];
  /** Values are drawn in this unit; samples are converted from ms where needed. */
  readonly unit: "ms" | "s";
  /** Top of the y scale, in `unit`. */
  readonly max: number;
  /** Recorded ms the time axis spans. */
  readonly spanMs: number;
  /** Events marked on the time axis, by name. */
  readonly marks: readonly string[];
  /** A dashed horizontal limit line, in `unit` (max_standby_streaming_delay). */
  readonly limit: number | null;
  /** Recorded ms at the left end of the time axis, for the marks (lines carry their own shift). */
  readonly startMs?: number;
}

/** The MySQL big-tx scene starts here, after the sample taken before the case settled. */
const BIG_TX_START_MS = 200;

/** Load start of a workers case: its lines start there. */
const WORKERS_SHIFT = (data: RecordedData, caseId: string) => eventAt(data, caseId, "load-start").t;

export function sceneSpec(data: RecordedData, id: SceneId): SceneSpec {
  switch (id) {
    case "steady":
      return {
        id,
        engine: "postgresql",
        caseId: "postgresql/steady",
        lines: [
          {
            key: "postgresql/steady/r1/write_lag_ms",
            label: "write_lag",
            tone: "idle",
            shiftMs: 0,
          },
          {
            key: "postgresql/steady/r1/flush_lag_ms",
            label: "flush_lag",
            tone: "probe",
            shiftMs: 0,
          },
          {
            key: "postgresql/steady/r1/replay_lag_ms",
            label: "replay_lag",
            tone: "on",
            shiftMs: 0,
          },
        ],
        unit: "ms",
        max: 10,
        spanMs: 8_000,
        marks: [],
        limit: null,
      };
    case "idle":
      return {
        id,
        engine: "postgresql",
        caseId: "postgresql/idle",
        lines: [
          {
            key: "postgresql/idle/r1/since_last_replay_ms",
            label: "now() - replay_ts",
            tone: "fail",
            shiftMs: 0,
          },
          { key: "postgresql/idle/r1/replay_lag_ms", label: "replay_lag", tone: "on", shiftMs: 0 },
        ],
        unit: "s",
        max: 14,
        spanMs: 12_000,
        marks: [],
        limit: null,
      };
    case "mysql-big-tx":
      return {
        id,
        engine: "mysql",
        caseId: "mysql/big-tx",
        lines: [
          {
            key: "mysql/big-tx/replica/seconds_behind_source",
            label: "Seconds_Behind_Source",
            tone: "fail",
            // The first sample still shows the lag left from loading the table.
            shiftMs: BIG_TX_START_MS,
          },
        ],
        unit: "s",
        max: 10,
        spanMs: lastSampleT(data, "mysql/big-tx/replica/seconds_behind_source") - BIG_TX_START_MS,
        marks: ["begin", "commit", "applied"],
        startMs: BIG_TX_START_MS,
        limit: null,
      };
    case "conflict":
      return {
        id,
        engine: "postgresql",
        caseId: "postgresql/conflict",
        lines: [
          {
            key: "postgresql/conflict/r1/replay_lag_ms",
            label: "replay_lag",
            tone: "fail",
            shiftMs: 0,
          },
        ],
        unit: "s",
        max: 6,
        spanMs: 12_000,
        marks: ["query-start", "vacuum", "query-canceled"],
        limit: 5,
      };
    case "feedback":
      return {
        id,
        engine: "postgresql",
        caseId: "postgresql/feedback",
        lines: [
          {
            key: "postgresql/feedback/r2/replay_lag_ms",
            label: "replay_lag",
            tone: "on",
            shiftMs: 0,
          },
        ],
        unit: "s",
        max: 6,
        spanMs: 12_000,
        marks: ["query-start", "vacuum", "query-done", "vacuum-again"],
        limit: 5,
      };
    case "workers": {
      const lines = (["1", "4", "16"] as const).map((workers, index) => {
        const caseId = `mysql/workers-${workers}`;
        return {
          key: `${caseId}/replica/seconds_behind_source`,
          label: workers,
          tone: (["fail", "probe", "on"] as const)[index] ?? "on",
          shiftMs: WORKERS_SHIFT(data, caseId),
        };
      });
      const span = Math.max(
        ...lines.map(
          (line) => eventAt(data, line.key.split("/replica")[0] ?? "", "applied").t - line.shiftMs,
        ),
      );
      return {
        id,
        engine: "mysql",
        caseId: "mysql/workers-1",
        lines,
        unit: "s",
        max:
          Math.ceil(Math.max(...lines.map((line) => peakOf(seriesOf(data, line.key)))) / 10) * 10,
        spanMs: Math.ceil(span / 10_000) * 10_000,
        marks: [],
        limit: null,
      };
    }
  }
}

function lastSampleT(data: RecordedData, key: string): number {
  return seriesOf(data, key).samples.at(-1)?.t ?? 0;
}

/** A sample value in the scene's unit. */
export function inUnit(spec: SceneSpec, line: SceneLine, value: number): number {
  const ms = line.key.endsWith("_ms");
  if (spec.unit === "s") return ms ? value / 1000 : value;
  return value;
}

export interface LineState {
  readonly line: SceneLine;
  /** Points drawn so far: [scene ms, value in unit or null]. */
  readonly points: readonly (readonly [number, number | null])[];
  /** The latest value shown, in unit; null when the server reported NULL. */
  readonly current: number | null;
  readonly started: boolean;
}

export interface SceneState {
  readonly lines: readonly LineState[];
  /** The latest marked event at or before the moment, if any. */
  readonly lastMark: CaseEvent | null;
  readonly marks: readonly CaseEvent[];
}

/** What a scene shows `ms` into its time axis. */
export function sceneStateAt(data: RecordedData, spec: SceneSpec, ms: number): SceneState {
  const lines = spec.lines.map((line) => {
    const series = seriesOf(data, line.key);
    const points = series.samples
      .map((sample) => [sample.t - line.shiftMs, sample.v] as const)
      .filter(([t]) => t >= 0 && t <= ms && t <= spec.spanMs)
      .map(([t, v]) => [t, v === null ? null : inUnit(spec, line, v)] as const);
    const last = points.at(-1);
    return { line, points, current: last ? last[1] : null, started: points.length > 0 };
  });
  const start = spec.startMs ?? 0;
  const marks = spec.marks
    .map((name) => eventsOf(data, spec.caseId).find((event) => event.name === name))
    .filter((event): event is CaseEvent => event !== undefined)
    .map((event) => ({ ...event, t: event.t - start }));
  const passed = marks.filter((event) => event.t <= ms);
  return { lines, marks, lastMark: passed.at(-1) ?? null };
}

/** How each scene ends, as its chapter tells it. */
export type Outcome =
  "caught-up" | "measure-null" | "lag-spike" | "query-canceled" | "dead-rows-kept";

export function outcomeOf(data: RecordedData, id: SceneId): Outcome {
  switch (id) {
    case "steady":
      return peakOf(seriesOf(data, "postgresql/steady/r1/replay_lag_ms")) < 100
        ? "caught-up"
        : "lag-spike";
    case "idle":
      return seriesOf(data, "postgresql/idle/r1/replay_lag_ms").samples.at(-1)?.v === null
        ? "measure-null"
        : "caught-up";
    case "mysql-big-tx":
      return peakOf(seriesOf(data, "mysql/big-tx/replica/seconds_behind_source")) >= 2
        ? "lag-spike"
        : "caught-up";
    case "conflict":
      return eventsOf(data, "postgresql/conflict").some((event) => event.name === "query-canceled")
        ? "query-canceled"
        : "caught-up";
    case "feedback":
      return /\b0 removed\b/.test(eventAt(data, "postgresql/feedback", "vacuum").note)
        ? "dead-rows-kept"
        : "caught-up";
    case "workers":
      return "lag-spike";
  }
}

/** Seconds from load start until the replica had applied every transaction. */
export function catchUpSeconds(data: RecordedData, workers: "1" | "4" | "16"): number {
  const caseId = `mysql/workers-${workers}`;
  return (eventAt(data, caseId, "applied").t - eventAt(data, caseId, "load-start").t) / 1000;
}

/** The scene plays recorded time this many times faster. */
export const SPEED: Readonly<Record<SceneId, number>> = {
  steady: 1.2,
  idle: 2,
  "mysql-big-tx": 1.6,
  conflict: 1.6,
  feedback: 1.6,
  workers: 5,
};

/** The card loops the conflict case. */
export const THUMBNAIL_SCENARIO = {
  scene: "conflict",
  periodMs: 12_000 / 1.6 + 1_400,
  stillAtMs: 12_000 / 1.6,
} as const satisfies { scene: SceneId; periodMs: number; stillAtMs: number };
