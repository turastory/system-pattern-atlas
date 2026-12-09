/**
 * A worker pool calling a dependency, on a virtual clock: the same pool as client.go in this
 * folder, without the network. Each worker takes the next job when it is free. A job to a
 * dependency that never answers ends only when the caller's timeout passes; with no timeout
 * (Client.Timeout 0, the net/http default) it never ends, and the worker never takes another job.
 *
 * Client.Timeout: https://pkg.go.dev/net/http#Client
 */

export type Job = "ok" | "hang";

export interface PoolConfig {
  readonly workers: number;
  readonly jobs: readonly Job[];
  /** Upper bound on one call; 0 waits forever. */
  readonly timeoutMs: number;
  /** How long an answered call takes. */
  readonly okMs: number;
}

export type Outcome = "ok" | "timedOut" | "waiting";

export interface JobRun {
  readonly job: number;
  readonly worker: number;
  readonly startMs: number;
  /** Infinity for a call still waiting. */
  readonly endMs: number;
  readonly outcome: Outcome;
}

export interface PoolReport {
  readonly started: number;
  readonly ok: number;
  readonly timedOut: number;
  /** Started and never ended. */
  readonly inFlight: number;
  readonly notStarted: number;
  readonly runs: readonly JobRun[];
}

/** Every `every`-th of `n` jobs goes to the dependency that never answers. */
export function hangEvery(n: number, every: number): Job[] {
  return Array.from({ length: n }, (_, i) => (i % every === every - 1 ? "hang" : "ok"));
}

/** Runs the jobs in order; the free worker with the lowest index takes the next one. */
export function runPool({ workers, jobs, timeoutMs, okMs }: PoolConfig): PoolReport {
  const freeAt = Array.from({ length: workers }, () => 0);
  const runs: JobRun[] = [];
  for (const [job, kind] of jobs.entries()) {
    const startMs = Math.min(...freeAt);
    if (startMs === Infinity) break; // every worker waits on a call that never ends
    const worker = freeAt.indexOf(startMs);
    let endMs = startMs + okMs;
    let outcome: Outcome = "ok";
    if (kind === "hang") {
      endMs = timeoutMs > 0 ? startMs + timeoutMs : Infinity;
      outcome = timeoutMs > 0 ? "timedOut" : "waiting";
    }
    freeAt[worker] = endMs;
    runs.push({ job, worker, startMs, endMs, outcome });
  }
  const count = (outcome: Outcome) => runs.filter((r) => r.outcome === outcome).length;
  return {
    started: runs.length,
    ok: count("ok"),
    timedOut: count("timedOut"),
    inFlight: count("waiting"),
    notStarted: jobs.length - runs.length,
    runs,
  };
}
