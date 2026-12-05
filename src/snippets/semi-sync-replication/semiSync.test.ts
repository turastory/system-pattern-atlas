import { describe, expect, it } from "vitest";

import {
  commit,
  MYSQL_DEFAULTS,
  readSemiSync,
  STATUS_SQL,
  unacknowledgedSince,
  type Db,
} from "@/snippets/semi-sync-replication/semiSync";

const settings = { ...MYSQL_DEFAULTS, timeoutMs: 2000 };

describe("semisync commit", () => {
  it("returns once the first replica acknowledges", () => {
    expect(commit(settings, true, [0.4, 0.9])).toEqual({
      returnedAfterMs: 0.4,
      acknowledged: true,
      visibleAfterMs: 0.4,
      operationalAfter: true,
    });
  });

  it("waits for as many replicas as wait_for_replica_count", () => {
    expect(commit({ ...settings, waitForReplicaCount: 2 }, true, [0.4, 0.9]).returnedAfterMs).toBe(
      0.9,
    );
  });

  it("times out and falls back to async when too few replicas answer", () => {
    const result = commit({ ...settings, waitForReplicaCount: 2 }, true, [0.4, null]);
    expect(result).toMatchObject({
      returnedAfterMs: 2000,
      acknowledged: false,
      operationalAfter: false,
    });
  });

  it("doesn't wait while async, and resumes once a replica answers", () => {
    expect(commit(settings, false, [null, null])).toMatchObject({
      returnedAfterMs: 0,
      operationalAfter: false,
    });
    expect(commit(settings, false, [0.5, null]).operationalAfter).toBe(true);
  });

  it("shows the row to other sessions before the ack with AFTER_COMMIT", () => {
    const paused = [1500, 1500];
    expect(commit({ ...settings, waitPoint: "AFTER_COMMIT" }, true, paused).visibleAfterMs).toBe(0);
    expect(commit(settings, true, paused).visibleAfterMs).toBe(1500);
  });
});

describe("semisync status", () => {
  it("reads the status variables and counts unacknowledged commits", async () => {
    const sent: string[] = [];
    const source = (noTx: string, status: string): Db => ({
      query: async (sql) => {
        sent.push(sql);
        return [
          { Variable_name: "Rpl_semi_sync_source_clients", Value: "2" },
          { Variable_name: "Rpl_semi_sync_source_status", Value: status },
          { Variable_name: "Rpl_semi_sync_source_yes_tx", Value: "694" },
          { Variable_name: "Rpl_semi_sync_source_no_tx", Value: noTx },
        ];
      },
    });
    const before = await readSemiSync(source("4", "ON"));
    const after = await readSemiSync(source("8", "OFF"));
    expect(sent).toEqual([STATUS_SQL, STATUS_SQL]);
    expect(before).toEqual({ operational: true, clients: 2, yesTx: 694, noTx: 4 });
    expect(after.operational).toBe(false);
    expect(unacknowledgedSince(before, after)).toBe(4);
  });
});
