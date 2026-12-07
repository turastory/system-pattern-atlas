import { describe, expect, it } from "vitest";

import {
  CONNECTIONS,
  connectionRun,
  replayRun,
  responseAt,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/tls-handshake/simulation";

const firstLines = (id: keyof typeof CONNECTIONS) =>
  connectionRun(CONNECTIONS[id]).messages.map((item) => item.lines[0]);

describe("tls handshake model", () => {
  it("answers at 200 ms on TLS 1.2 and 150 ms on TLS 1.3 at a 50 ms round trip", () => {
    expect(connectionRun(CONNECTIONS.full12).endsAt).toBe(200);
    expect(connectionRun(CONNECTIONS.full13).endsAt).toBe(150);
    expect(connectionRun(CONNECTIONS.resumed12).endsAt).toBe(150);
    expect(connectionRun(CONNECTIONS.early13).endsAt).toBe(100);
  });

  it("ends every run when the model in handshake.ts says the first byte arrives", () => {
    for (const connection of Object.values(CONNECTIONS))
      expect(connectionRun(connection).endsAt).toBe(responseAt(connection));
  });

  it("starts with TCP and sends the request after the last server flight", () => {
    expect(firstLines("full12")).toEqual([
      "SYN",
      "SYN-ACK",
      "ClientHello",
      "ServerHello",
      "ClientKeyExchange",
      "ChangeCipherSpec",
      "GET /",
      "200 OK",
    ]);
    const get = connectionRun(CONNECTIONS.full13).messages.find((item) => item.id === "get");
    expect(get?.lines).toEqual(["Finished", "GET /"]);
  });

  it("drops the certificate when resuming and carries the request in early data", () => {
    const lines = (id: keyof typeof CONNECTIONS) =>
      connectionRun(CONNECTIONS[id]).messages.flatMap((item) => item.lines);
    expect(lines("full13")).toContain("Certificate");
    expect(lines("resumed13")).not.toContain("Certificate");
    expect(lines("early13")).toContain("early data");
    expect(lines("early13")).not.toContain("GET /");
  });

  it("accepts the replayed first flight a second time", () => {
    const run = replayRun();
    expect(run.messages.filter((item) => item.lines.includes("200 OK"))).toHaveLength(2);
    expect(run.messages.find((item) => item.id === "replay-flight0")?.tone).toBe("fail");
  });

  it("replays a TLS 1.3 connection in the thumbnail", () => {
    expect(THUMBNAIL_SCENARIO.run.endsAt).toBe(150);
  });
});
