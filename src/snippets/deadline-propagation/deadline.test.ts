import { describe, expect, it } from "vitest";

import {
  Deadline,
  DeadlineExceededError,
  encodeGrpcTimeout,
  parseGrpcTimeout,
  withDeadline,
} from "@/snippets/deadline-propagation/deadline";

describe("grpc-timeout header", () => {
  it("encodes whole milliseconds, rounding up", () => {
    expect(encodeGrpcTimeout(600)).toBe("600m");
    expect(encodeGrpcTimeout(0.4)).toBe("1m");
    expect(encodeGrpcTimeout(0)).toBe("0n");
    expect(encodeGrpcTimeout(-5)).toBe("0n");
  });

  it("switches to seconds past 8 digits of milliseconds", () => {
    expect(encodeGrpcTimeout(99_999_999)).toBe("99999999m");
    expect(encodeGrpcTimeout(100_000_000)).toBe("100000S");
  });

  it("parses every unit of the protocol", () => {
    expect(parseGrpcTimeout("1H")).toBe(3_600_000);
    expect(parseGrpcTimeout("2M")).toBe(120_000);
    expect(parseGrpcTimeout("1S")).toBe(1000);
    expect(parseGrpcTimeout("250m")).toBe(250);
    expect(parseGrpcTimeout("1500u")).toBe(1.5);
    expect(parseGrpcTimeout("2000000n")).toBe(2);
  });

  it("rejects values the protocol does not allow", () => {
    for (const bad of ["", "100", "123456789m", "1.5S", "-1S", "10s"]) {
      expect(() => parseGrpcTimeout(bad), bad).toThrow();
    }
  });
});

describe("Deadline", () => {
  it("passes the time left down a chain, as in the SRE book example (30 s, 7 s, 4 s)", () => {
    const a = Deadline.fromTimeout(0, 30_000);
    const toB = a.outgoingHeaders(7_000)!;
    expect(toB["grpc-timeout"]).toBe("23000m");

    // B's clock reads something else entirely; only the time left matters.
    const b = Deadline.fromGrpcTimeout(1_000_000, toB["grpc-timeout"]!);
    expect(b.outgoingHeaders(1_004_000)?.["grpc-timeout"]).toBe("19000m");
  });

  it("keeps a reserve back and sends nothing once the budget is spent", () => {
    const deadline = Deadline.fromTimeout(0, 100);
    expect(deadline.outgoingTimeoutMs(50, 20)).toBe(30);
    expect(deadline.outgoingHeaders(50, 20)).toEqual({
      "grpc-timeout": "30m",
      "x-envoy-upstream-rq-timeout-ms": "30",
    });
    expect(deadline.outgoingTimeoutMs(80, 20)).toBeNull();
    expect(deadline.expired(99)).toBe(false);
    expect(deadline.expired(100)).toBe(true);
  });

  it("reads an absolute deadline against the local clock, so skew moves it", () => {
    const senderDeadline = 10_000;
    const aheadBy300 = Deadline.fromAbsolute(senderDeadline);
    // At true time 9_800 a clock 300 ms ahead reads 10_100: already expired.
    expect(aheadBy300.expired(9_800 + 300)).toBe(true);
    // The same moment with a relative timeout of 200 ms received: still 200 ms left.
    expect(Deadline.fromGrpcTimeout(9_800 + 300, "200m").remainingMs(9_800 + 300)).toBe(200);
  });
});

describe("withDeadline", () => {
  it("returns the result when the work finishes in time", async () => {
    const deadline = Deadline.fromTimeout(Date.now(), 1000);
    await expect(withDeadline(deadline, async () => "done")).resolves.toBe("done");
  });

  it("aborts the work when the deadline passes", async () => {
    const deadline = Deadline.fromTimeout(Date.now(), 20);
    let aborted = false;
    const work = (signal: AbortSignal) =>
      new Promise<string>((resolve) => {
        signal.addEventListener("abort", () => {
          aborted = true;
        });
        setTimeout(() => resolve("too late"), 500);
      });
    await expect(withDeadline(deadline, work)).rejects.toBeInstanceOf(DeadlineExceededError);
    expect(aborted).toBe(true);
  });

  it("does not start work when the deadline has already passed", async () => {
    const deadline = Deadline.fromTimeout(0, 10);
    let started = false;
    const work = async () => {
      started = true;
    };
    await expect(withDeadline(deadline, work, () => 10)).rejects.toBeInstanceOf(
      DeadlineExceededError,
    );
    expect(started).toBe(false);
  });
});
