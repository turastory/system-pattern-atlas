/**
 * Connection pooling as recorded runs (research/verify/connection-pooling, copied to
 * recordedRuns.ts). Local runs on one machine: postgres:17.12 in Docker with default settings
 * (max_connections 100, scram-sha-256 logins), PgBouncer 1.26 from the PGDG apt repository in
 * the same image, a Node 24 client on the host using snippets/connection-pooling/pool.ts.
 * - 200 requests one after another, a connection per request (connect) or through a Pool
 *   (pool); the rtt-* runs repeat them through a proxy that adds about 1 ms each way.
 * - 2000 requests from 50 workers (burst-*; text only).
 * - 12 instances, each opening a Pool of 10 (instances).
 * - Pool max 5, acquireTimeoutMillis 200, 20 ms queries arriving 150, 220 or 300 per second
 *   (little-*).
 * - 200 clients directly or through PgBouncer in transaction mode (direct-200, bouncer-200), and
 *   a SET seen by another client through PgBouncer (bouncer-set; text only).
 *
 * Thumbnail scenario (stage.ts THUMB_REQUESTS, the first requests of connect and pool):
 * - Two lanes start together.
 * - The top lane opens a connection before every query (amber, then grey).
 * - The bottom lane reuses one connection and fits many more queries in the same time.
 */
import {
  RECORDED,
  type RecordedRow,
} from "@/entities/pattern/catalog/connection-pooling/recordedRuns";

export type SceneId = "connect" | "pool" | "instances" | "little" | "bouncer";

export const RUN = {
  connect: "cp/connect",
  pool: "cp/pool",
  rttConnect: "cp/rtt-connect",
  rttPool: "cp/rtt-pool",
  burstConnect: "cp/burst-connect",
  burstPool: "cp/burst-pool",
  instances: "cp/instances",
  little150: "cp/little-150",
  little220: "cp/little-220",
  little300: "cp/little-300",
  direct200: "cp/direct-200",
  bouncer200: "cp/bouncer-200",
  bouncerSet: "cp/bouncer-set",
} as const;

export function runRows(run: string): readonly RecordedRow[] {
  return RECORDED.rows.filter((row) => row.run === run);
}

/** The first row of `run` with this metric (and node when given). */
export function recorded(run: string, metric: string, node?: string): RecordedRow {
  const found = runRows(run).find(
    (row) => row.metric === metric && (node === undefined || row.node === node),
  );
  if (!found) throw new Error(`no recorded row ${run} ${metric} ${node ?? ""}`);
  return found;
}

export const num = (run: string, metric: string, node?: string) =>
  Number(recorded(run, metric, node).value);

const noteNumber = (note: string, key: string) =>
  Number(new RegExp(`${key}=([\\d.]+)`).exec(note)?.[1] ?? NaN);

/** A request of a sequential run: when it started, how long it took, and the connect part. */
export interface Request {
  readonly start: number;
  readonly ms: number;
  /** Time to open the connection (TCP, startup, SCRAM) before the query; 0 when reused. */
  readonly connectMs: number;
}

export function requests(run: string): readonly Request[] {
  return runRows(run)
    .filter((row) => row.metric === "request")
    .map((row) => {
      const connectMs = noteNumber(row.note, "connect_ms");
      return {
        start: row.tMs,
        ms: Number(row.value),
        connectMs: Number.isNaN(connectMs) ? 0 : connectMs,
      };
    });
}

export interface SequentialRun {
  readonly run: string;
  readonly requests: readonly Request[];
  readonly total: number;
  readonly elapsedMs: number;
  readonly opened: number;
}

function sequential(run: string): SequentialRun {
  return {
    run,
    requests: requests(run),
    total: Number(/requests=(\d+)/.exec(recorded(run, "elapsed_ms").note)?.[1]),
    elapsedMs: num(run, "elapsed_ms"),
    opened: num(run, "connections_opened"),
  };
}

export const SEQUENTIAL = {
  connect: sequential(RUN.connect),
  pool: sequential(RUN.pool),
} as const;

/** One instance of the instances run: how many of its pool's connections opened. */
export interface Instance {
  readonly name: string;
  readonly atMs: number;
  readonly opened: number;
  readonly refused: number;
}

export const INSTANCES: readonly Instance[] = runRows(RUN.instances)
  .filter((row) => row.metric === "pool_open")
  .map((row) => {
    const [opened = 0] = row.value.split("/").map(Number);
    return {
      name: row.node,
      atMs: row.tMs,
      opened,
      refused: Number.isNaN(noteNumber(row.note, "refused")) ? 0 : noteNumber(row.note, "refused"),
    };
  });

export const POOL_MAX = 10;

/** A sample of the pool in a little-* run. */
export interface PoolSample {
  readonly t: number;
  readonly inUse: number;
  readonly waiting: number;
}

export interface LittleRun {
  readonly run: string;
  readonly rate: number;
  readonly samples: readonly PoolSample[];
  readonly holdMs: number;
  readonly offered: number;
  readonly inUseMean: number;
  readonly timeouts: number;
  readonly requests: number;
  readonly waitP50Ms: number;
}

function little(run: string): LittleRun {
  return {
    run,
    rate: noteNumber(recorded(run, "requests").note, "rate_per_s"),
    samples: runRows(run)
      .filter((row) => row.metric === "sample")
      .map((row) => {
        const [inUse = 0, waiting = 0] = row.value.split("/").map(Number);
        return { t: row.tMs, inUse, waiting };
      }),
    holdMs: num(run, "hold_mean_ms"),
    offered: num(run, "offered_connections"),
    inUseMean: num(run, "in_use_mean"),
    timeouts: num(run, "timeouts"),
    requests: num(run, "requests"),
    waitP50Ms: num(run, "wait_p50_ms"),
  };
}

export const LITTLE_MAX = 5;
export const LITTLE_TIMEOUT_MS = 200;
export const LITTLE = [little(RUN.little150), little(RUN.little300)] as const;
export const LITTLE_END_MS = 3_000;

export const BOUNCER = {
  clients: 200,
  direct: {
    connected: num(RUN.direct200, "connected"),
    refused: num(RUN.direct200, "refused"),
    backends: num(RUN.direct200, "backends"),
  },
  bouncer: {
    connected: num(RUN.bouncer200, "clients_connected"),
    transactions: num(RUN.bouncer200, "transactions_done"),
    backends: num(RUN.bouncer200, "backends_max"),
  },
  poolSize: 10,
} as const;

/** Scene loop: the run plays over `playMs` whatever its real length, then holds the end. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end, both lanes drawn. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
