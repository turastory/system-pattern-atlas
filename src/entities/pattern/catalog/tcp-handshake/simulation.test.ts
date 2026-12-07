import { describe, expect, it } from "vitest";

import {
  connectReturnsAt,
  handshakeRun,
  requestsRun,
  responseTimes,
  synSends,
  THUMBNAIL_SCENARIO,
  timeWaitAt,
} from "@/entities/pattern/catalog/tcp-handshake/simulation";

describe("tcp handshake model", () => {
  it("returns from connect() after one round trip and answers after two", () => {
    const run = handshakeRun(50);
    expect(run.messages.map((item) => item.lines[0])).toEqual(["SYN", "SYN-ACK", "ACK", "200 OK"]);
    expect(connectReturnsAt(run)).toBe(50);
    expect(run.endsAt).toBe(100);
  });

  it("sends the request with the final ACK", () => {
    const ack = handshakeRun(50).messages.find((item) => item.id === "ack");
    expect(ack?.lines).toEqual(["ACK", "GET /"]);
    expect(ack?.sendAt).toBe(50);
  });

  it("finishes three requests in 300 ms on new connections and 200 ms on one", () => {
    expect(responseTimes(requestsRun(50, 3, false))).toEqual([100, 200, 300]);
    expect(responseTimes(requestsRun(50, 3, true))).toEqual([100, 150, 200]);
  });

  it("keeps closed connections in TIME_WAIT for 60 s", () => {
    expect(timeWaitAt(29_900, 300, 100)).toBe(300);
    expect(timeWaitAt(60_000, 300, 100)).toBe(299);
    expect(timeWaitAt(89_800, 300, 100)).toBe(1);
    expect(timeWaitAt(90_000, 300, 100)).toBe(0);
  });

  it("places SYN sends on the Linux schedule from the connection's start", () => {
    expect(synSends(1000).slice(0, 8)).toEqual([1000, 2000, 3000, 4000, 5000, 6000, 8000, 12000]);
  });

  it("replays the handshake run in the thumbnail", () => {
    expect(THUMBNAIL_SCENARIO.run.endsAt * THUMBNAIL_SCENARIO.slowdown).toBe(2400);
  });
});
