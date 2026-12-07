import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { BURST_3S, BURST_9S, TCP_RUN } from "@/entities/pattern/catalog/tcp-handshake/verifiedRun";
import { synSchedule } from "@/snippets/tcp-handshake/handshake";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const lines = readFileSync(
  resolve(process.cwd(), "evidence/verify/tcp-handshake/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
const header = lines.find((cells) => cells[0] === "scenario") ?? [];
const rows = lines
  .filter((cells) => cells.length === header.length && cells[0] !== "scenario")
  .map((cells) => Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])));
const of = (scenario: string) => rows.filter((row) => row.scenario === scenario);

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return Math.round(value * 10) / 10;
}

describe("tcp handshake recorded run matches results.tsv", () => {
  it("records the setup", () => {
    expect(meta.date).toBe(TCP_RUN.date);
    expect(meta.image).toBe(TCP_RUN.image);
    expect(meta.kernel).toBe(TCP_RUN.kernel);
    expect(Number(meta.netem_delay_ms_each_way) * 2).toBe(TCP_RUN.rttMs);
    expect(Number(meta.server_somaxconn)).toBe(TCP_RUN.somaxconn);
    expect(meta.client_tcp_syn_retries).toBe("6");
    expect(meta.client_tcp_syn_linear_timeouts).toBe("4");
    expect(meta.client_ip_local_port_range).toBe(TCP_RUN.portRange.join(" "));
  });

  it("copies the medians of connect() and of requests on new and reused connections", () => {
    expect(median(of("connect").map((row) => Number(row.connect_ms)))).toBe(TCP_RUN.connectMs);
    expect(median(of("http-new").map((row) => Number(row.first_byte_ms)))).toBe(
      TCP_RUN.newConnectionRequestMs,
    );
    expect(median(of("http-reuse").map((row) => Number(row.first_byte_ms)))).toBe(
      TCP_RUN.reusedConnectionRequestMs,
    );
  });

  it("copies every burst row and the overflow counts", () => {
    for (const [scenario, copied] of [
      ["burst-3s", BURST_3S],
      ["burst-9s", BURST_9S],
    ] as const) {
      expect(
        of(scenario).map((row) => [
          Number(row.start_ms),
          Number(row.connect_ms),
          Number(row.first_byte_ms),
        ]),
      ).toEqual(copied);
      expect(of(scenario).every((row) => row.status === "ok")).toBe(true);
    }
    expect(BURST_3S).toHaveLength(TCP_RUN.burst3s.connections);
    expect(BURST_9S).toHaveLength(TCP_RUN.burst9s.connections);
    expect(Number(meta.listen_overflows_burst_3s)).toBe(TCP_RUN.burst3s.listenOverflows);
    expect(Number(meta.listen_overflows_burst_9s)).toBe(TCP_RUN.burst9s.listenOverflows);
  });

  it("copies the TIME_WAIT counts", () => {
    expect(Number(meta.churn_connections)).toBe(TCP_RUN.churn.connections);
    expect(Number(meta.churn_time_wait_before)).toBe(TCP_RUN.churn.timeWaitBefore);
    expect(Number(meta.churn_time_wait_now)).toBe(TCP_RUN.churn.timeWaitAfter);
    expect(Number(meta.churn_time_wait_after_70s)).toBe(TCP_RUN.churn.timeWaitAfter70s);
  });

  it("lands every slow connect() near a SYN send of the Linux schedule plus one round trip", () => {
    const sends = synSchedule().sends;
    for (const [, connectMs] of [...BURST_3S, ...BURST_9S]) {
      if (connectMs < 3 * TCP_RUN.rttMs) continue;
      const nearest = Math.min(...sends.map((at) => Math.abs(connectMs - (at + TCP_RUN.rttMs))));
      expect(nearest).toBeLessThan(300);
    }
  });
});
