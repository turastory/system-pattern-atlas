import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  affectedRows,
  engineOf,
  outcomeOf,
  ptOscUpdates,
  rebuiltTable,
  rowsOf,
  runEnd,
  SCENARIOS,
  stateAt,
  THUMBNAIL_KEYS,
  THUMBNAIL_SCENARIO,
  thumbnailRunMs,
  timingsOf,
} from "@/entities/pattern/catalog/online-ddl/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/online-ddl/verifiedRuns";

describe("online DDL recorded runs", () => {
  it("matches results.tsv", () => {
    const tsv = readFileSync(
      resolve(process.cwd(), "evidence/verify/online-ddl/results.tsv"),
      "utf8",
    );
    const parsed: Record<string, Record<string, string>> = {};
    for (const row of tsv.trimEnd().split("\n").slice(1)) {
      const [scenario = "", key = "", ...rest] = row.split("\t");
      (parsed[scenario] ??= {})[key] = rest.join("\t");
    }
    expect(VERIFIED).toEqual(parsed);
  });

  it("names the servers and tool it ran on", () => {
    expect(engineOf("copy-add-index")).toBe("MySQL 8.4.13");
    expect(engineOf("pg-create-index")).toBe("PostgreSQL 17.12");
    expect(engineOf("pt-osc-add-column")).toBe("pt-online-schema-change 3.7.2");
  });

  it("records the refusals the chapters quote", () => {
    expect(VERIFIED["instant-add-index-refused"]?.["ddl.result"]).toContain("errno=1845");
    expect(VERIFIED["inplace-change-type-refused"]?.["ddl.result"]).toContain(
      "Cannot change column type INPLACE",
    );
    expect(VERIFIED["copy-lock-none-refused"]?.["ddl.result"]).toContain(
      "COPY algorithm requires a lock",
    );
    expect(VERIFIED["pg-cic-in-transaction"]?.result).toContain("sqlstate=25001");
    expect(VERIFIED["pg-cic-failed-leaves-invalid"]?.["after.index"]).toContain("valid=false");
    expect(VERIFIED["pg-cic-waits-for-old-transaction"]?.["before_commit.ddl_wait"]).toContain(
      "Lock/virtualxid",
    );
    expect(VERIFIED["pt-osc-blocked"]?.["tool.exit"]).toBe("12");
  });
});

describe("online DDL model", () => {
  it("blocks the UPDATE only where the DDL locks out writes", () => {
    expect(
      Object.fromEntries(SCENARIOS.map((scenario) => [scenario, outcomeOf({ scenario })])),
    ).toEqual({
      "copy-add-index": "blocked",
      "inplace-add-index": "online",
      "instant-add-column": "online",
      "copy-change-type": "blocked",
      "pg-create-index": "blocked",
      "pg-create-index-concurrently": "online",
      "pg-change-type": "blocked",
      "pg-add-column-default": "online",
      "pt-osc-add-column": "online",
    });
  });

  it("ends a blocked UPDATE with its DDL", () => {
    for (const scenario of SCENARIOS) {
      if (outcomeOf({ scenario }) !== "blocked") continue;
      const [ddl, dml] = rowsOf({ scenario });
      expect(Math.abs(dml.end - ddl.end)).toBeLessThan(30);
    }
  });

  it("tells a table rebuild from an in-place change", () => {
    expect(rebuiltTable({ scenario: "copy-add-index" })).toBe(true);
    expect(rebuiltTable({ scenario: "inplace-add-index" })).toBe(false);
    expect(rebuiltTable({ scenario: "instant-add-column" })).toBe(false);
    expect(rebuiltTable({ scenario: "pg-change-type" })).toBe(true);
    expect(rebuiltTable({ scenario: "pg-add-column-default" })).toBe(false);
    expect(affectedRows({ scenario: "copy-add-index" })).toBe(3_000_000);
    expect(affectedRows({ scenario: "instant-add-column" })).toBe(0);
  });

  it("draws the pt-osc run as setup, copy, swap and a stream of UPDATEs", () => {
    const [tool, updates] = rowsOf({ scenario: "pt-osc-add-column" });
    expect(tool.spans.map((span) => span.activity)).toEqual(["setup", "work", "setup"]);
    expect(tool.swapAt).toBe(3625);
    expect(updates.spans).toEqual([{ from: 0, to: 3646, activity: "stream" }]);
    expect(ptOscUpdates()).toEqual({ count: 17, failed: 0, medianMs: 5, maxMs: 264 });
    expect(stateAt(updates, 1000)).toBe("stream");
    expect(stateAt(tool, 4000)).toBe("done");
  });

  it("loops COPY against INPLACE on the card", () => {
    expect(THUMBNAIL_KEYS.map((key) => key.scenario)).toEqual([
      "copy-add-index",
      "inplace-add-index",
    ]);
    expect(thumbnailRunMs()).toBe(runEnd({ scenario: "copy-add-index" }));
    const stillRunMs =
      (THUMBNAIL_SCENARIO.stillAtMs / THUMBNAIL_SCENARIO.playMs) * thumbnailRunMs();
    const [, copyUpdate] = rowsOf({ scenario: "copy-add-index" });
    const [inplace] = rowsOf({ scenario: "inplace-add-index" });
    expect(stateAt(copyUpdate, stillRunMs)).toBe("waiting");
    expect(stateAt(inplace, stillRunMs)).toBe("done");
    expect(timingsOf({ scenario: "inplace-add-index" }).updateMs).toBeLessThan(100);
  });
});
