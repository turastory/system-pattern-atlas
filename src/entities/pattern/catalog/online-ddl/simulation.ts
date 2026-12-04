/*
 * Thumbnail scenario (THUMBNAIL_KEYS below): MySQL 8.4.13, a 3,000,000-row table.
 * - Start: the same index is added twice, once with ALGORITHM=COPY and once with
 *   ALGORITHM=INPLACE, LOCK=NONE; 300 ms in, another session sends one UPDATE.
 * - Event: COPY rebuilds the whole table; INPLACE builds only the index.
 * - Notice: under COPY the UPDATE waits about 6 s for the copy to end; under INPLACE it returns
 *   in milliseconds while the build goes on.
 */

/**
 * Online DDL simulation. Every run is a recorded run on a real MySQL 8.4 or PostgreSQL 17
 * server, or pt-online-schema-change against MySQL (research/verify/online-ddl/results.tsv,
 * turned into verifiedRuns.ts); this module replays it as two rows on a time axis: the schema
 * change and an UPDATE of one row from another session.
 *
 * Scenarios (3,000,000 rows unless noted; the UPDATE starts 300 ms after the DDL):
 * - copy-add-index:               ALTER TABLE ... ADD INDEX, ALGORITHM=COPY
 * - inplace-add-index:            ALTER TABLE ... ADD INDEX, ALGORITHM=INPLACE, LOCK=NONE
 * - instant-add-column:           ALTER TABLE ... ADD COLUMN, ALGORITHM=INSTANT
 * - copy-change-type:             ALTER TABLE ... MODIFY amount BIGINT (no ALGORITHM clause)
 * - pg-create-index:              PostgreSQL CREATE INDEX
 * - pg-create-index-concurrently: PostgreSQL CREATE INDEX CONCURRENTLY
 * - pg-change-type:               PostgreSQL ALTER COLUMN amount TYPE bigint
 * - pg-add-column-default:        PostgreSQL ADD COLUMN ... NOT NULL DEFAULT 0
 * - pt-osc-add-column:            pt-online-schema-change ADD COLUMN on 1,000,000 rows, with an
 *                                 UPDATE every 200 ms from another session
 */

import { VERIFIED } from "@/entities/pattern/catalog/online-ddl/verifiedRuns";

export type Scenario =
  | "copy-add-index"
  | "inplace-add-index"
  | "instant-add-column"
  | "copy-change-type"
  | "pg-create-index"
  | "pg-create-index-concurrently"
  | "pg-change-type"
  | "pg-add-column-default"
  | "pt-osc-add-column";

export interface Params {
  readonly scenario: Scenario;
}

export const SCENARIOS: readonly Scenario[] = [
  "copy-add-index",
  "inplace-add-index",
  "instant-add-column",
  "copy-change-type",
  "pg-create-index",
  "pg-create-index-concurrently",
  "pg-change-type",
  "pg-add-column-default",
  "pt-osc-add-column",
];

/** An UPDATE that took longer than this waited for the DDL; shorter ones ran alongside it. */
export const BLOCKED_MS = 500;

const data = (scenario: string) => {
  const values = VERIFIED[scenario];
  if (!values) throw new Error(`no recorded run ${scenario}`);
  return values;
};

const num = (scenario: string, key: string): number => {
  const value = Number(data(scenario)[key]);
  if (!Number.isFinite(value)) throw new Error(`${scenario} has no number ${key}`);
  return value;
};

export function isPostgres(scenario: Scenario): boolean {
  return scenario.startsWith("pg-");
}

/** "MySQL 8.4.13", "PostgreSQL 17.12" or "pt-online-schema-change 3.7.2". */
export function engineOf(scenario: Scenario): string {
  if (scenario === "pt-osc-add-column") return data(scenario).tool ?? "";
  if (!isPostgres(scenario)) return `MySQL ${data("versions").mysql ?? ""}`;
  const version = /PostgreSQL (\d+\.\d+)/.exec(data("versions").postgresql ?? "")?.[1] ?? "";
  return `PostgreSQL ${version}`;
}

/**
 * What a row is doing over a stretch: setup work, the main work, waiting for a lock, or (the
 * pt-osc UPDATE row) a stream of short UPDATEs, one every 200 ms.
 */
export type Activity = "setup" | "work" | "waiting" | "stream";

export interface Span {
  readonly from: number;
  readonly to: number;
  readonly activity: Activity;
}

export interface Row {
  readonly kind: "ddl" | "dml";
  readonly spans: readonly Span[];
  /** Moments on the row: the table swap of pt-online-schema-change. */
  readonly swapAt: number | null;
  readonly end: number;
}

/** The DDL row and the UPDATE row of a recorded run. */
export function rowsOf({ scenario }: Params): [Row, Row] {
  if (scenario === "pt-osc-add-column") {
    const triggers = num(scenario, "triggers_seen_ms");
    const swap = num(scenario, "swapped_seen_ms");
    const end = num(scenario, "tool.end_ms");
    return [
      {
        kind: "ddl",
        spans: [
          { from: 0, to: triggers, activity: "setup" },
          { from: triggers, to: swap, activity: "work" },
          { from: swap, to: end, activity: "setup" },
        ],
        swapAt: swap,
        end,
      },
      {
        // The writer sent an UPDATE every 200 ms from the start until the tool exited; the run
        // recorded their count, failures, median and slowest time.
        kind: "dml",
        spans: [{ from: 0, to: end, activity: "stream" }],
        swapAt: null,
        end,
      },
    ];
  }
  const ddlFrom = num(scenario, "ddl.start_ms");
  const ddlEnd = num(scenario, "ddl.end_ms");
  const dmlFrom = num(scenario, "dml.start_ms");
  const dmlEnd = num(scenario, "dml.end_ms");
  const blocked = dmlEnd - dmlFrom > BLOCKED_MS;
  return [
    {
      kind: "ddl",
      spans: [{ from: ddlFrom, to: ddlEnd, activity: "work" }],
      swapAt: null,
      end: ddlEnd,
    },
    {
      kind: "dml",
      spans: [
        {
          from: dmlFrom,
          to: Math.max(dmlEnd, dmlFrom + 1),
          activity: blocked ? "waiting" : "work",
        },
      ],
      swapAt: null,
      end: dmlEnd,
    },
  ];
}

/** The UPDATEs sent during the pt-online-schema-change run. */
export function ptOscUpdates(): { count: number; failed: number; medianMs: number; maxMs: number } {
  const scenario = "pt-osc-add-column";
  return {
    count: num(scenario, "updates.count"),
    failed: num(scenario, "updates.failed"),
    medianMs: num(scenario, "updates.median_ms"),
    maxMs: num(scenario, "updates.max_ms"),
  };
}

/** How long the DDL took and how long the UPDATE (the slowest one for pt-osc) took, in ms. */
export function timingsOf({ scenario }: Params): { ddlMs: number; updateMs: number } {
  if (scenario === "pt-osc-add-column")
    return { ddlMs: num(scenario, "tool.end_ms"), updateMs: num(scenario, "updates.max_ms") };
  return { ddlMs: num(scenario, "ddl.took_ms"), updateMs: num(scenario, "dml.took_ms") };
}

/** Whether the table was rebuilt: a new InnoDB table id, or a new PostgreSQL relfilenode. */
export function rebuiltTable({ scenario }: Params): boolean | null {
  const values = data(scenario);
  const flag = values.table_id_changed ?? values.table_rewritten;
  return flag === undefined ? null : flag === "true";
}

/** Rows the statement reported as affected (MySQL), or null. */
export function affectedRows({ scenario }: Params): number | null {
  const match = /affected=(\d+)/.exec(data(scenario)["ddl.result"] ?? "");
  return match ? Number(match[1]) : null;
}

/**
 * How the run ends:
 * - blocked: the UPDATE waited for the DDL to finish
 * - online:  every UPDATE ran alongside the DDL
 */
export type Outcome = "blocked" | "online";

export function outcomeOf(params: Params): Outcome {
  const [, dml] = rowsOf(params);
  return dml.spans.some((span) => span.activity === "waiting") ? "blocked" : "online";
}

export function runEnd(params: Params): number {
  return Math.max(...rowsOf(params).map((row) => row.end));
}

export type RowState = "idle" | Activity | "done";

export function stateAt(row: Row, t: number): RowState {
  const span = row.spans.find((item) => t >= item.from && t < item.to);
  if (span) return span.activity;
  const first = row.spans[0];
  if (!first || t < first.from) return "idle";
  return "done";
}

/** The two runs the card compares, on one time axis. */
export const THUMBNAIL_KEYS: readonly Params[] = [
  { scenario: "copy-add-index" },
  { scenario: "inplace-add-index" },
];

export const THUMBNAIL_SCENARIO = {
  /** The 6.3 s COPY run played over 6 s, then the end stays for 2 s. */
  playMs: 6000,
  holdMs: 2000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: 3 s into the runs, INPLACE done, the UPDATE under COPY still waiting. */
  get stillAtMs() {
    return Math.round((3000 / thumbnailRunMs()) * this.playMs);
  },
};

export function thumbnailRunMs(): number {
  return Math.max(...THUMBNAIL_KEYS.map(runEnd));
}

/** Run time at a point of a loop that plays `runMs` over `playMs` and then holds the end. */
export function runTimeAt(loopMs: number, runMs: number, playMs: number): number {
  return Math.min(runMs, (loopMs / playMs) * runMs);
}
