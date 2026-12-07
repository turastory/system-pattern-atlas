import { describe, expect, it } from "vitest";

import {
  connectTimeMs,
  LINUX_SYN_DEFAULTS,
  requestTimeMs,
  synSchedule,
  timeWaitSockets,
} from "@/snippets/tcp-handshake/handshake";

describe("synSchedule", () => {
  it("matches the ip-sysctl example: RTOs 1, 1, 1, 1, 1, 2, 4 s with 4 linear timeouts", () => {
    const { sends } = synSchedule();
    const gaps = sends.slice(1).map((at, index) => at - sends[index]!);
    expect(gaps.slice(0, 7)).toEqual([1000, 1000, 1000, 1000, 1000, 2000, 4000]);
  });

  it("sends the last retransmission at 67 s and gives up at 131 s by default", () => {
    const { sends, giveUpAtMs } = synSchedule();
    expect(sends).toEqual([0, 1000, 2000, 3000, 4000, 5000, 7000, 11000, 19000, 35000, 67000]);
    expect(giveUpAtMs).toBe(131_000);
  });

  it("doubles from the first timeout without linear timeouts (RFC 6298 backoff)", () => {
    const { sends, giveUpAtMs } = synSchedule({ ...LINUX_SYN_DEFAULTS, linearTimeouts: 0 });
    expect(sends).toEqual([0, 1000, 3000, 7000, 15000, 31000, 63000]);
    expect(giveUpAtMs).toBe(127_000);
  });
});

describe("connectTimeMs", () => {
  it("takes one round trip when the SYN is answered", () => {
    expect(connectTimeMs(50)).toBe(50);
  });

  it("lands on the next retransmission when SYNs are dropped", () => {
    expect(connectTimeMs(50, 600)).toBe(1050);
    expect(connectTimeMs(50, 8000)).toBe(11050);
  });

  it("gives up when the server drops SYNs past the last retransmission", () => {
    expect(connectTimeMs(50, 70_000)).toBeNull();
  });
});

describe("requestTimeMs and timeWaitSockets", () => {
  it("doubles the time of a small request on a new connection", () => {
    expect(requestTimeMs(50, false)).toBe(100);
    expect(requestTimeMs(50, true)).toBe(50);
  });

  it("keeps 60 s of closed connections in TIME-WAIT", () => {
    expect(timeWaitSockets(100)).toBe(6000);
  });
});
