import { describe, expect, it } from "vitest";

import {
  EXPECTED_INTERVAL_MS,
  MODEL,
  row,
  rowsEndMs,
  rowStats,
  THUMBNAIL_SCENARIO,
} from "@/entities/pattern/catalog/coordinated-omission/simulation";

const stats = (kind: Parameters<typeof row>[0]) => rowStats(row(kind))!;

describe("coordinated omission model", () => {
  it("sends all 600 requests at p99 2 ms while the service is steady", () => {
    expect(stats("steady")).toEqual({ count: 600, p99Ms: 2, slow: 0 });
  });

  it("leaves 2 slow records and 28 unsent requests in the closed loop during the pause", () => {
    expect(stats("closed")).toEqual({ count: 572, p99Ms: 2, slow: 2 });
  });

  it("records every request due in the pause in the open loop", () => {
    expect(stats("open")).toEqual({ count: 600, p99Ms: 242, slow: 26 });
  });

  it("hides the pause again when a pooled sender measures from the actual send", () => {
    expect(stats("poolSend").p99Ms).toBe(2);
    expect(stats("poolIntended").p99Ms).toBe(248);
  });

  it("fills in the closed loop's missing samples at the expected interval", () => {
    expect(EXPECTED_INTERVAL_MS).toBe(20);
    const corrected = row("corrected");
    expect(corrected.bars.filter((bar) => bar.isSynthetic)).toHaveLength(27);
    expect(stats("corrected").p99Ms).toBe(252);
    const synthetic = corrected.bars.filter((bar) => bar.isSynthetic);
    expect(Math.min(...synthetic.map((bar) => bar.doneMs))).toBeGreaterThanOrEqual(
      MODEL.durationMs - 20,
    );
  });

  it("shows the thumbnail's closed and open rows to the end of the run", () => {
    const rows = THUMBNAIL_SCENARIO.rows.map((kind) => row(kind));
    expect(rows.map((item) => item.kind)).toEqual(["closed", "open"]);
    expect(rowsEndMs(rows)).toBeLessThanOrEqual(THUMBNAIL_SCENARIO.stillAtMs);
  });
});
