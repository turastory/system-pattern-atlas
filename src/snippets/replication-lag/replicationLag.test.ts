import { describe, expect, it } from "vitest";

import {
  behindMs,
  LAG_SQL,
  readLag,
  withinLag,
  type Db,
  type StandbyLag,
} from "@/snippets/replication-lag/replicationLag";

const lag = (overrides: Partial<StandbyLag>): StandbyLag => ({
  standby: "r1",
  writeLagMs: 0.2,
  flushLagMs: 0.9,
  replayLagMs: 1.0,
  replayBytes: 0,
  ...overrides,
});

describe("replication lag", () => {
  it("reads one row per standby from pg_stat_replication", async () => {
    const sent: string[] = [];
    const primary: Db = {
      query: async (text) => {
        sent.push(text);
        return {
          rows: [
            {
              application_name: "r1",
              write_lag_ms: "0.2",
              flush_lag_ms: "0.9",
              replay_lag_ms: null,
              replay_bytes: "0",
            },
          ],
        };
      },
    };
    await expect(readLag(primary)).resolves.toEqual([
      { standby: "r1", writeLagMs: 0.2, flushLagMs: 0.9, replayLagMs: null, replayBytes: 0 },
    ]);
    expect(sent).toEqual([LAG_SQL]);
  });

  it("counts a standby with nothing left to replay as 0 behind, even with NULL or old lag", () => {
    expect(behindMs(lag({ replayLagMs: null, replayBytes: 0 }))).toBe(0);
    expect(behindMs(lag({ replayLagMs: 4_000, replayBytes: 0 }))).toBe(0);
  });

  it("uses replay_lag while WAL is left to replay", () => {
    expect(behindMs(lag({ replayLagMs: 5_115, replayBytes: 626_360 }))).toBe(5_115);
    expect(withinLag(lag({ replayLagMs: 5_115, replayBytes: 626_360 }), 1_000)).toBe(false);
    expect(withinLag(lag({ replayLagMs: 400, replayBytes: 104 }), 1_000)).toBe(true);
  });

  it("treats a standby that is behind with no measured lag as too far behind", () => {
    expect(behindMs(lag({ replayLagMs: null, replayBytes: 8_192 }))).toBeNull();
    expect(withinLag(lag({ replayLagMs: null, replayBytes: 8_192 }), 60_000)).toBe(false);
  });
});
