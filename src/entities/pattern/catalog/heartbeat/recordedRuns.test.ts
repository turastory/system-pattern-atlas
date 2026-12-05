import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/heartbeat/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/heartbeat/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

describe("heartbeat recorded traces match results.tsv", () => {
  const rows = readResults();

  it("copies every heartbeat and signal of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const arrivals = own
        .filter((row) => row.kind === "heartbeat")
        .map((row) => Number(row.recv_ms))
        .sort((a, b) => a - b);
      expect(recorded.arrivals).toEqual(arrivals);
      expect(recorded.signals).toEqual(
        own
          .filter((row) => row.kind === "signal")
          .map((row) => ({ signal: row.note, atMs: Number(row.sent_ms) })),
      );
      expect(own.find((row) => row.kind === "config")?.note).toContain(
        `interval_ms=${recorded.intervalMs} `,
      );
    }
    expect(RECORDED.cases.map((item) => item.case)).toEqual([
      ...new Set(rows.map((row) => row.case)),
    ]);
  });

  it("records the date, image, Go and kernel versions", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      image: RECORDED.image,
      go: RECORDED.go,
      kernel: RECORDED.kernel,
    });
  });
});
