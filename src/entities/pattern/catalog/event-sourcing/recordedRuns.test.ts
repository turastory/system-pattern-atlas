import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/event-sourcing/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const lines = readFileSync(
  resolve(process.cwd(), "evidence/verify/event-sourcing/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const meta = Object.fromEntries(lines.filter((cells) => cells.length === 2));
const value = (id: string, metric: string) =>
  lines.find((cells) => cells[0] === id && cells[1] === metric)?.[2];
const num = (id: string, metric: string) => Number(value(id, metric));

describe("event-sourcing recorded runs match results.tsv", () => {
  it("records the date and server", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.server_version).toContain(RECORDED.serverVersion);
  });

  it("copies the replay times", () => {
    for (const [events, ms] of Object.entries(RECORDED.replayMs)) {
      expect(num(`replay/${events}`, "replay_ms_median")).toBe(ms);
      expect(num(`replay/${events}`, "events_read")).toBe(Number(events));
    }
  });

  it("copies the snapshot runs", () => {
    const s = RECORDED.snapshot;
    expect(num("snapshot/full", "events_read")).toBe(s.streamEvents);
    expect(num("snapshot/full", "replay_ms_median")).toBe(s.fullMs);
    expect(num("snapshot/every-1000", "snapshots")).toBe(s.snapshots);
    expect(num("snapshot/every-1000", "events_read")).toBe(s.eventsAfterSnapshot);
    expect(num("snapshot/every-1000", "replay_ms_median")).toBe(s.fromSnapshotMs);
    expect(value("snapshot/every-1000", "same_state")).toBe("true");
  });

  it("copies the races", () => {
    expect(value("race/update-in-place", "accepted_withdrawals")).toBe("true,true");
    expect(num("race/update-in-place", "final_balance")).toBe(RECORDED.overwrite.finalBalance);
    expect(num("race/update-in-place", "rows_kept")).toBe(RECORDED.overwrite.rowsKept);
    expect(value("race/expected-version", "a_append")).toBe("ok");
    expect(value("race/expected-version", "b_append")).toBe(RECORDED.expectedVersion.bAppend);
    expect(value("race/expected-version", "b_retry")).toBe("rejected: insufficient funds");
    expect(num("race/expected-version", "final_balance")).toBe(
      RECORDED.expectedVersion.bRetryBalance,
    );
    expect(num("race/expected-version", "events_kept")).toBe(RECORDED.expectedVersion.eventsKept);
    expect(value("race/in-flight", "b_waiting_on_lock")).toBe(String(RECORDED.inFlight.bWaited));
    expect(value("race/in-flight", "b_append")).toBe(RECORDED.inFlight.bAppend);
    const busy = RECORDED.eightWriters;
    expect(num("race/eight-writers", "events")).toBe(busy.events);
    expect(num("race/eight-writers", "max_version")).toBe(busy.events);
    expect(num("race/eight-writers", "distinct_versions")).toBe(busy.distinctVersions);
    expect(num("race/eight-writers", "conflicts_40001")).toBe(busy.conflicts40001);
    expect(num("race/eight-writers", "conflicts_23505")).toBe(busy.conflicts23505);
  });

  it("copies append-only, upcasting and the temporal query", () => {
    expect(value("append-only", "update")).toBe(RECORDED.appendOnly.update);
    expect(value("append-only", "delete")).toBe(RECORDED.appendOnly.delete);
    expect(num("upcast/none", "balance")).toBe(RECORDED.upcast.without);
    expect(num("upcast/v1-to-v2", "balance")).toBe(RECORDED.upcast.with);
    expect(num("upcast/v1-to-v2", "v1_rows_after")).toBe(RECORDED.upcast.v1RowsAfter);
    for (const [time, balance] of Object.entries(RECORDED.asOf))
      expect(num(`temporal/as-of 2026-12-01 ${time}+09`, "balance")).toBe(balance);
  });
});
