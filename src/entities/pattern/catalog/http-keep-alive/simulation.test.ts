import { describe, expect, it } from "vitest";

import {
  backendAccepts,
  backendConnections,
  clientRequests,
  connections,
  count,
  idleOf,
  outcomeOf,
  RUN,
  SCENES,
  type TimelineScene,
} from "@/entities/pattern/catalog/http-keep-alive/simulation";

describe("http-keep-alive recorded runs", () => {
  it("reads each request's outcome from its note", () => {
    expect(outcomeOf({ err: "eof", resent: "false", reused: "true" })).toBe("failed");
    expect(outcomeOf({ err: "-", resent: "true", reused: "false" })).toBe("resent");
    expect(outcomeOf({ err: "-", resent: "false", reused: "true" })).toBe("reused");
    expect(outcomeOf({ err: "-", resent: "false", reused: "false" })).toBe("opened");
  });

  it("opens a connection per request without keep-alive and one with it", () => {
    for (const run of [RUN.newConn, RUN.newConnTls]) {
      expect(count(clientRequests(run), "opened")).toBe(20);
      expect(backendAccepts(run)).toHaveLength(20);
    }
    for (const run of [RUN.reuse, RUN.reuseTls]) {
      expect(count(clientRequests(run), "opened")).toBe(1);
      expect(backendAccepts(run)).toHaveLength(1);
    }
  });

  it("logs every accepted connection the backend counted", () => {
    for (const run of [RUN.newConn, RUN.pool2, RUN.pool16, RUN.proxyPlain, RUN.proxyPooled])
      expect(backendAccepts(run)).toHaveLength(backendConnections(run));
  });

  it("opens many more backend connections with the default idle pool", () => {
    expect(clientRequests(RUN.pool2)).toHaveLength(400);
    expect(backendAccepts(RUN.pool16)).toHaveLength(16);
    expect(backendAccepts(RUN.pool2).length).toBeGreaterThan(100);
  });

  it("fails POSTs only near keepalive_timeout and never with a shorter client timeout", () => {
    expect(idleOf(RUN.racePost, "failed").every((idle) => idle >= 950 && idle <= 1000)).toBe(true);
    expect(count(clientRequests(RUN.raceGet), "failed")).toBe(0);
    expect(count(clientRequests(RUN.raceShort), "failed")).toBe(0);
    expect(clientRequests(RUN.racePost)).toHaveLength(42);
  });

  it("uses a new connection after every 50 requests", () => {
    const requests = clientRequests(RUN.cap);
    expect(connections(requests)).toBe(4);
    expect(requests.map((r, i) => (r.outcome === "opened" ? i : -1)).filter((i) => i >= 0)).toEqual(
      [0, 50, 100, 150],
    );
  });

  it("ends each timeline after its last answer", () => {
    const scene = SCENES.new as TimelineScene;
    for (const row of scene.rows)
      for (const request of row.requests)
        expect(request.sent + request.took).toBeLessThan(scene.endMs);
  });
});
