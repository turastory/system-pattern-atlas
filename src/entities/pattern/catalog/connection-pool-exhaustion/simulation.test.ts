import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  PROTECTED_PARAMS,
  replay,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/connection-pool-exhaustion/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/connection-pool-exhaustion/verifiedRuns";
import { ConnectionPool, type Ticket } from "@/snippets/connection-pool-exhaustion/pool";

const RESULTS = resolve(process.cwd(), "../research/verify/connection-pool-exhaustion/results.tsv");

/** HikariCP prints the measured wait, which varies by a millisecond or so between runs. */
const anyWait = (message: string) => message.replace(/after \d+ms/, "after <wait>ms");

function recorded(scenario: string, key: string): string {
  const value = VERIFIED[scenario]?.[key];
  if (value === undefined) throw new Error(`no recorded ${scenario}.${key}`);
  return value;
}

/**
 * Replays a recorded HikariCP scenario on pool.ts, 1 ms at a time: two holders borrow at 0 and
 * keep their connection for `holdMs`, a third borrower asks at `askAt`.
 */
function contention(connectionTimeout: number, holdMs: number, askAt: number) {
  const pool = new ConnectionPool({
    poolName: "atlas",
    maximumPoolSize: 2,
    connectionTimeout,
    leakDetectionThreshold: 0,
  });
  const holders = [pool.acquire(0, "holder1"), pool.acquire(0, "holder2")];
  let borrower: Ticket | null = null;
  for (let now = 1; now <= 6000; now += 1) {
    if (now === holdMs) for (const holder of holders) pool.release(holder.lease!, now);
    if (now === askAt) borrower = pool.acquire(now, "borrower");
    pool.tick(now);
  }
  return borrower!;
}

describe("verifiedRuns.ts matches results.tsv", () => {
  it("has every recorded row", () => {
    const [, ...lines] = readFileSync(RESULTS, "utf8").trimEnd().split("\n");
    expect(lines.length).toBeGreaterThan(80);
    for (const line of lines) {
      const [scenario = "", key = "", ...rest] = line.split("\t");
      expect(VERIFIED[scenario]?.[key]).toBe(rest.join("\t"));
    }
  });
});

describe("pool.ts against the recorded HikariCP 7.1.0 runs", () => {
  it("times out a borrower after connectionTimeout with HikariCP's message", () => {
    const ticket = contention(1000, 3000, 200);
    expect(ticket.status).toBe("timedOut");
    expect(ticket.settledAt! - ticket.askedAt).toBe(1000);
    expect(Number(recorded("timeout", "borrower.waited_ms"))).toBeGreaterThanOrEqual(1000);
    expect(Number(recorded("timeout", "borrower.waited_ms"))).toBeLessThan(1050);
    expect(recorded("timeout", "borrower.result")).toBe("java.sql.SQLTransientConnectionException");
    expect(ticket.error).toBe(
      "atlas - Connection is not available, request timed out after 1000ms " +
        "(total=2, active=2, idle=0, waiting=0)",
    );
    expect(anyWait(recorded("timeout", "borrower.message"))).toBe(
      anyWait(ticket.error!.replace("atlas - ", "atlas-timeout - ")),
    );
  });

  it("makes the wait the latency when the timeout is long enough", () => {
    const ticket = contention(5000, 3000, 200);
    expect(ticket.status).toBe("granted");
    expect(ticket.settledAt! - ticket.askedAt).toBe(2800);
    expect(Number(recorded("wait", "borrower.waited_ms"))).toBeCloseTo(2800, -2);
  });

  it("gets the connection back when statement_timeout cancels the slow query", () => {
    expect(recorded("statement-timeout", "holder1.query")).toBe(
      "error sqlstate=57014 message=ERROR: canceling statement due to statement timeout",
    );
    const ticket = contention(5000, 1000, 200);
    expect(ticket.settledAt! - ticket.askedAt).toBe(800);
    expect(Number(recorded("statement-timeout", "borrower.waited_ms"))).toBeCloseTo(800, -2);
  });

  it("reports a leak once after leakDetectionThreshold and keeps the connection lent", () => {
    const pool = new ConnectionPool({
      poolName: "atlas-leak",
      maximumPoolSize: 2,
      connectionTimeout: 1000,
      leakDetectionThreshold: 2000,
    });
    pool.acquire(0, "leaked1");
    pool.acquire(0, "leaked2");
    const reportedAt: number[] = [];
    let borrower: Ticket | null = null;
    for (let now = 1; now <= 4000; now += 1) {
      if (now === 2500) borrower = pool.acquire(now, "borrower");
      reportedAt.push(...pool.tick(now).leaks.map(() => now));
    }
    expect(reportedAt).toEqual([2000, 2000]);
    expect(borrower!.status).toBe("timedOut");
    expect(anyWait(borrower!.error!)).toBe(anyWait(recorded("leak", "borrower.message")));
    // HikariCP logged both warnings about 2000 ms in; PostgreSQL saw both sessions idle.
    expect(recorded("leak", "log.0")).toMatch(/^200\dms .*Connection leak detection triggered/);
    expect(recorded("leak", "log.3")).toMatch(/^200\dms .*Connection leak detection triggered/);
    expect(recorded("leak", "pg_stat_activity.app_states")).toBe("idle=2");
  });

  it("records the server-side cap and the reserved superuser slots", () => {
    expect(recorded("max-connections", "max_connections")).toBe("8");
    expect(recorded("max-connections", "superuser_reserved_connections")).toBe("3");
    expect(recorded("max-connections", "app.opened")).toBe("5");
    expect(recorded("max-connections", "app.refused_sqlstate")).toBe("53300");
    expect(recorded("max-connections", "superuser.connect")).toBe("ok");
  });
});

describe("connection pool exhaustion simulation", () => {
  it("serves everything before the trigger with about two connections busy", () => {
    const simulation = replay(1990);
    expect(simulation.phase()).toBe("steady");
    expect(simulation.ordersMeanLatency(0, 2000)).toBe(20);
    expect(simulation.totals()).toMatchObject({ ordersFailed: 0, reportsFailed: 0 });
  });

  it("thumbnail still frame: slow reports hold every connection and /orders wait", () => {
    const simulation = replay(THUMBNAIL_SCENARIO.stillAtMs);
    expect(simulation.phase()).toBe("waiting");
    expect(simulation.connections().map((view) => view.holder)).toEqual(
      Array.from({ length: 10 }, () => "reports"),
    );
    const waiters = simulation.waiters();
    expect(waiters.filter((wait) => wait.endpoint === "orders")).toHaveLength(201);
    expect(waiters[0]).toEqual({ pool: "main", endpoint: "orders", waitedMs: 2000 });
    expect(simulation.totals(8000, 9000).ordersOk).toBe(0);
  });

  it("turns the wait into /orders latency, though the /orders query stays 20 ms", () => {
    const simulation = replay(15_000);
    expect(Math.round(simulation.ordersMeanLatency(12_000, 14_000))).toBe(3991);
    expect(simulation.totals().ordersFailed).toBe(0);
  });

  it("fails /orders after connectionTimeout instead, with HikariCP's message", () => {
    const simulation = replay(12_000, { ...DEFAULT_PARAMS, connectionTimeout: 1000 });
    expect(simulation.phase()).toBe("timing-out");
    expect(simulation.successRate("orders", 8000, 12_000)).toBe(0);
    expect(simulation.lastError).toBe(
      "app - Connection is not available, request timed out after 1000ms " +
        "(total=10, active=10, idle=0, waiting=100)",
    );
  });

  it("keeps /orders fast with the config example: statement_timeout frees the connections", () => {
    const simulation = replay(20_000, PROTECTED_PARAMS);
    expect(simulation.phase()).toBe("steady");
    expect(simulation.totals()).toMatchObject({ ordersFailed: 0, poolTimeouts: 0 });
    expect(simulation.totals().ordersMaxLatencyMs).toBe(20);
    expect(simulation.totals(4000, 20_000)).toMatchObject({ reportsOk: 0, statementTimeouts: 32 });
  });

  it("keeps /orders fast with a separate /reports pool, while reports queue up", () => {
    const simulation = replay(20_000, { ...DEFAULT_PARAMS, reportPoolSize: 3 });
    expect(simulation.totals().ordersMaxLatencyMs).toBe(20);
    expect(simulation.waiters().every((wait) => wait.endpoint === "reports")).toBe(true);
    expect(simulation.waiters()).toHaveLength(27);
  });

  it("drains the pool through leaks; leakDetectionThreshold reports them but gives none back", () => {
    const simulation = replay(14_000, PROTECTED_PARAMS, { atMs: 2000, kind: "leak" });
    expect(simulation.connections().every((view) => view.leaked && view.leakReported)).toBe(true);
    expect(simulation.totals().leakWarnings).toBe(10);
    // PostgreSQL runs nothing; every session is idle, yet the pool has none to lend.
    expect(simulation.runningQueries).toBe(0);
    expect(simulation.successRate("orders", 9000, 14_000)).toBe(0);
  });

  it("replays the same run", () => {
    expect(replay(15_000).totals()).toEqual(replay(15_000).totals());
  });
});
