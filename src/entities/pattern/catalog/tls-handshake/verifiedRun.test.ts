import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { TLS_RUN, type TimingId } from "@/entities/pattern/catalog/tls-handshake/verifiedRun";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
const evidence = (name: string) =>
  readFileSync(resolve(process.cwd(), `evidence/verify/tls-handshake/${name}`), "utf8");
const lines = evidence("results.tsv")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
const header = lines.find((cells) => cells[0] === "scenario") ?? [];
const rows = lines
  .filter((cells) => cells.length === header.length && cells[0] !== "scenario")
  .map((cells) => Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])));
const log = evidence("nginx-access.log").trim().split("\n");

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return Math.round(value * 10) / 10;
}

/** New connections: all 10 rows. Resumed and kept-alive: requests 2 to 11. */
function measured(id: TimingId) {
  const selected = rows.filter(
    (row) => row.scenario === id && (id.endsWith("-new") || row.index !== "0"),
  );
  return {
    count: selected.length,
    connectMs: median(selected.map((row) => Number(row.connect_ms))),
    appconnectMs: median(selected.map((row) => Number(row.appconnect_ms))),
    firstByteMs: median(selected.map((row) => Number(row.first_byte_ms))),
  };
}

describe("tls handshake recorded run matches results.tsv and nginx-access.log", () => {
  it("records the versions and a passing nginx -t on the page's nginx.conf", () => {
    expect(meta.date).toBe(TLS_RUN.date);
    expect(meta.image).toBe(TLS_RUN.image);
    expect(meta.nginx).toBe(TLS_RUN.nginx);
    expect(meta.server_openssl).toBe(TLS_RUN.serverOpenssl);
    expect(meta.client_curl).toBe(TLS_RUN.curl);
    expect(meta.client_openssl).toBe(TLS_RUN.clientOpenssl);
    expect(Number(meta.netem_delay_ms_each_way) * 2).toBe(TLS_RUN.rttMs);
    expect(meta.nginx_t).toBe("successful");
  });

  it.each(Object.keys(TLS_RUN.rows) as TimingId[])("copies the medians of %s", (id) => {
    const { count, ...timing } = measured(id);
    expect(count).toBe(10);
    expect(timing).toEqual(TLS_RUN.rows[id]);
  });

  it("logs TLS 1.2 and TLS 1.3 sessions resumed by nginx", () => {
    expect(log.filter((line) => line.startsWith("TLSv1.2 reused=r"))).toHaveLength(10);
    expect(log.filter((line) => line.startsWith("TLSv1.3 reused=r"))).toHaveLength(13);
  });

  it("accepted the same early data twice and refused the early POST with 425", () => {
    expect(meta["early_get-1"]).toBe(
      `${TLS_RUN.early.first.status} ${TLS_RUN.early.first.earlyData}`,
    );
    expect(meta["early_get-2"]).toBe(
      `${TLS_RUN.early.replayed.status} ${TLS_RUN.early.replayed.earlyData}`,
    );
    expect(meta.early_post).toBe(`${TLS_RUN.early.post.status} ${TLS_RUN.early.post.earlyData}`);
    const early = log.filter((line) => line.includes("early=1"));
    expect(early).toEqual([
      'TLSv1.3 reused=r early=1 "GET /early HTTP/1.1" 200',
      'TLSv1.3 reused=r early=1 "GET /early HTTP/1.1" 200',
      'TLSv1.3 reused=r early=1 "POST /early HTTP/1.1" 425',
    ]);
  });
});
