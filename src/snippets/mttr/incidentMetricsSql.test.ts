import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { DEFINITIONS } from "@/snippets/mttr/incidentMetrics";
import sql from "@/snippets/mttr/incident_metrics.sql?raw";

/*
 * research/verify/mttr/run.sh ran this file with psql on postgres:17 over the generated log and
 * compared every number with incidentMetrics.ts (mttr/sql rows). percentile_cont:
 * https://www.postgresql.org/docs/17/functions-aggregate.html (read 2026-12-07).
 */
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/mttr/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find((cells) => cells[0] === "mttr/sql" && cells[5] === node && cells[6] === metric)?.[7] ??
  "";

describe("mttr incident_metrics.sql", () => {
  it("is the file psql ran, and every number agreed with the TypeScript", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/mttr/incident_metrics.sql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "sql_sha256"));
    expect(cell("compare", "matched")).toBe("16/16");
    expect(rows.find((cells) => cells[0] === "mttr/sql")?.[3]).toMatch(/^17\./);
  });

  it("spans the same timestamps as incidentMetrics.ts", () => {
    const column = (stamp: string) => (stamp === "start" ? "started_at" : `${stamp}_at`);
    expect(sql).toContain(
      "SELECT 'ttd' AS definition, cause, started_at AS from_at, detected_at AS to_at",
    );
    for (const [name, [from, to]] of Object.entries(DEFINITIONS).slice(1))
      expect(sql, name).toContain(`SELECT '${name}', cause, ${column(from)}, ${column(to)}`);
    expect(sql).toContain(
      "SELECT 'failed_deployment_recovery', cause, started_at, recovered_at\n    FROM incidents WHERE cause = 'deploy'",
    );
    expect(sql.match(/percentile_cont\(0\.5\)/g)).toHaveLength(2);
  });
});
