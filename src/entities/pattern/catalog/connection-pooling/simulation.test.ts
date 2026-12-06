import { describe, expect, it } from "vitest";

import {
  BOUNCER,
  INSTANCES,
  LITTLE,
  LITTLE_MAX,
  num,
  recorded,
  RUN,
  SEQUENTIAL,
} from "@/entities/pattern/catalog/connection-pooling/simulation";

describe("connection-pooling scenes", () => {
  it("opens a connection per request, or one connection for the pool", () => {
    expect(SEQUENTIAL.connect.opened).toBe(200);
    expect(SEQUENTIAL.pool.opened).toBe(1);
    expect(SEQUENTIAL.connect.requests.every((r) => r.connectMs > 0)).toBe(true);
    expect(SEQUENTIAL.pool.requests.filter((r) => r.connectMs > 0)).toHaveLength(1);
    expect(num(RUN.connect, "connect_p50_ms")).toBeGreaterThan(num(RUN.connect, "query_p50_ms"));
    expect(SEQUENTIAL.connect.elapsedMs).toBeGreaterThan(5 * SEQUENTIAL.pool.elapsedMs);
    expect(recorded(RUN.connect, "request").note).toContain("scram_iterations=4096");
  });

  it("pays several round trips to connect once they are longer", () => {
    expect(num(RUN.rttConnect, "connect_p50_ms")).toBeGreaterThan(
      3 * num(RUN.rttConnect, "query_p50_ms"),
    );
    expect(num(RUN.rttConnect, "elapsed_ms")).toBeGreaterThan(4 * num(RUN.rttPool, "elapsed_ms"));
    expect(num(RUN.burstConnect, "backends_max")).toBeGreaterThan(10);
    expect(num(RUN.burstPool, "backends_max")).toBe(10);
  });

  it("refuses connections past the free slots of max_connections", () => {
    expect(recorded(RUN.instances, "settings").value).toContain("max_connections=100");
    expect(INSTANCES).toHaveLength(12);
    expect(INSTANCES.reduce((sum, i) => sum + i.opened, 0)).toBe(96);
    expect(INSTANCES.reduce((sum, i) => sum + i.refused, 0)).toBe(24);
    expect(recorded(RUN.instances, "pool_open", "app12").note).toContain("sqlstate=53300");
    expect(recorded(RUN.instances, "superuser_connect").value).toBe("ok");
  });

  it("matches Little's law below the pool size and queues above it", () => {
    const [slow, fast] = LITTLE;
    expect(slow.offered).toBeLessThan(LITTLE_MAX);
    expect(Math.abs(slow.inUseMean - slow.offered)).toBeLessThan(0.2);
    expect(slow.timeouts).toBe(0);
    expect(fast.offered).toBeGreaterThan(LITTLE_MAX);
    expect(fast.inUseMean).toBe(LITTLE_MAX);
    expect(fast.timeouts).toBeGreaterThan(0);
    expect(Math.max(...fast.samples.map((s) => s.inUse))).toBe(LITTLE_MAX);
  });

  it("serves 200 clients with 10 backends through PgBouncer", () => {
    expect(BOUNCER.direct.connected + BOUNCER.direct.refused).toBe(200);
    expect(BOUNCER.bouncer).toEqual({ connected: 200, transactions: 2000, backends: 10 });
    expect(recorded(RUN.bouncerSet, "reads", "clientB").value).toBe("app.tenant=a");
    const pidA = /server_pid=(\d+)/.exec(recorded(RUN.bouncerSet, "set", "clientA").note)?.[1];
    expect(recorded(RUN.bouncerSet, "reads", "clientB").note).toContain(`server_pid=${pidA}`);
  });
});
