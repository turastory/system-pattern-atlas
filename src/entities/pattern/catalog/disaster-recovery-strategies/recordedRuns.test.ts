import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/disaster-recovery-strategies/recordedRuns";

// Vitest runs from site/; the recorded run is copied next to it under evidence/.
function readResults() {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/disaster-recovery-strategies/results.tsv"),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

const int = (value: string | undefined) => Math.round(Number(value)) + 0;

describe("disaster-recovery-strategies recorded runs match results.tsv", () => {
  const rows = readResults();

  it("copies every request, backup, event and summary of every case", () => {
    for (const recorded of RECORDED.cases) {
      const own = rows.filter((row) => row.case === recorded.case);
      const of = (kind: string) => own.filter((row) => row.kind === kind);
      expect(recorded.requests).toEqual(
        of("req").map((row) => [
          int(row.t_ms),
          row.op === "w" ? 0 : 1,
          row.region === "a" ? 0 : 1,
          row.status === "200" ? 1 : 0,
          int(row.ms),
          row.lost === "1" ? 1 : 0,
          Number((row.actor ?? "").slice(1)),
        ]),
      );
      expect(recorded.backups).toEqual(of("backup").map((row) => [int(row.t_ms), int(row.ms)]));
      expect(recorded.events.map((event) => event[1])).toEqual(of("event").map((row) => row.actor));
      expect(recorded.config).toEqual(of("config").map((row) => row.note));
      const summary = (actor: string) => of("summary").find((row) => row.actor === actor);
      expect(recorded.summary.lostWrites).toBe(Number(summary("lost_writes")?.status));
      expect(recorded.summary.rtoMs).toBe(Number(summary("rto_ms")?.ms));
    }
    expect(RECORDED.cases.map((item) => item.case)).toEqual([
      ...new Set(rows.map((row) => row.case)),
    ]);
  });

  it("records the date, image and server version", () => {
    expect(rows[0]).toMatchObject({
      date: RECORDED.date,
      image: RECORDED.image,
      server_version: RECORDED.version,
    });
  });
});
