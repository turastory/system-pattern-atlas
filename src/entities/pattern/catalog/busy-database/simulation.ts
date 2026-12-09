/**
 * Busy Database on one database connection. The recorded runs (recordedRuns.ts) give how long
 * each way of answering the request keeps the database engine busy and how long the rest takes.
 * This model puts `clients` callers in a closed loop on a single connection: a request waits for
 * the connection, holds it for `dbMs`, then spends `appMs` in the application, which is assumed
 * to scale out (no queue there), and the caller sends the next request at once. Numbers it gives
 * are "in this simulation", not measurements.
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - Two lanes are the same connection serving requests back to back over the same time.
 * - In the top lane each request also formats its result in SQL (an amber tail), so it is longer.
 * - The viewer should notice the bottom lane fitting more requests into the same time.
 */
import {
  outsideMs,
  RECORDED,
  type WayName,
} from "@/entities/pattern/catalog/busy-database/recordedRuns";

export type SceneId = "format" | "queue" | "move" | "fetch" | "detect";

export interface ConnectionOptions {
  readonly dbMs: number;
  readonly appMs: number;
  readonly clients: number;
  /** Requests to complete before the run stops. */
  readonly requests: number;
}

export interface ConnectionReport {
  readonly completed: number;
  readonly throughputPerSec: number;
  readonly meanResponseMs: number;
  /** Most requests waiting for the connection at one time. */
  readonly maxWaiting: number;
}

/** Runs the closed loop; every request is served first come, first served on the connection. */
export function oneConnection({
  dbMs,
  appMs,
  clients,
  requests,
}: ConnectionOptions): ConnectionReport {
  if (dbMs <= 0 || clients < 1) throw new RangeError("dbMs > 0 and clients >= 1");
  // Times at which each client next asks for the connection.
  const ready = Array.from({ length: clients }, () => 0);
  let free = 0;
  let completed = 0;
  let responseSum = 0;
  let maxWaiting = 0;
  let last = 0;
  while (completed < requests) {
    // The earliest asker gets the connection next (ties by client index).
    let who = 0;
    for (let i = 1; i < clients; i += 1) if (ready[i]! < ready[who]!) who = i;
    const asked = ready[who]!;
    const start = Math.max(free, asked);
    maxWaiting = Math.max(maxWaiting, ready.filter((at) => at <= start).length - 1);
    free = start + dbMs;
    const done = free + appMs;
    responseSum += done - asked;
    ready[who] = done;
    last = Math.max(last, done);
    completed += 1;
  }
  return {
    completed,
    throughputPerSec: (completed / last) * 1_000,
    meanResponseMs: responseSum / completed,
    maxWaiting,
  };
}

/** The steady state of the loop: the connection caps throughput at 1 / dbMs. */
export function steadyState(dbMs: number, appMs: number, clients: number) {
  const throughputPerSec = Math.min(clients / (dbMs + appMs), 1 / dbMs) * 1_000;
  return { throughputPerSec, responseMs: (clients / throughputPerSec) * 1_000 };
}

const runs = new Map<string, ConnectionReport>();

/** A recorded way on one connection with `clients` callers (computed once, then reused). */
export function recordedOnOneConnection(name: WayName, clients: number): ConnectionReport {
  const key = `${name}:${clients}`;
  let report = runs.get(key);
  if (!report) {
    const way = RECORDED[name];
    report = oneConnection({
      dbMs: way.engineMs,
      appMs: outsideMs(way),
      clients,
      requests: 20_000,
    });
    runs.set(key, report);
  }
  return report;
}

/** Caller counts the queue scene and the story use; Azure's load test stepped up to 50 users. */
export const CLIENTS = [1, 10, 50] as const;

/** Scene loop: the run plays over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_TIMING = {
  playMs: 4_000,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end frame. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};
