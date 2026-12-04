import { describe, expect, it } from "vitest";

import {
  append,
  committed,
  durable,
  emptyLog,
  flush,
  mayWritePage,
  redo,
  type Pages,
} from "@/snippets/write-ahead-log/writeAheadLog";

const ZERO: Pages = { A: { value: 0, lsn: 0 }, B: { value: 0, lsn: 0 } };

describe("write-ahead log rules", () => {
  it("numbers records in order and flushes up to a position", () => {
    let log = emptyLog;
    ({ log } = append(log, { kind: "update", tx: "T1", page: "A", value: 1 }));
    const second = append(log, { kind: "commit", tx: "T1" });
    expect(second.lsn).toBe(2);
    expect(flush(second.log, 1).flushed).toBe(1);
    expect(flush(second.log).flushed).toBe(2);
  });

  it("lets a page be written only after its record is flushed", () => {
    const { log } = append(emptyLog, { kind: "update", tx: "T1", page: "A", value: 1 });
    expect(mayWritePage({ value: 1, lsn: 1 }, log)).toBe(false);
    expect(mayWritePage({ value: 1, lsn: 1 }, flush(log))).toBe(true);
  });

  it("redoes flushed changes the data file lacks, and loses the unflushed ones", () => {
    let log = emptyLog;
    ({ log } = append(log, { kind: "update", tx: "T1", page: "A", value: 1 }));
    ({ log } = append(log, { kind: "commit", tx: "T1" }));
    log = flush(log);
    ({ log } = append(log, { kind: "update", tx: "T2", page: "B", value: 2 }));
    ({ log } = append(log, { kind: "commit", tx: "T2" }));
    expect(durable(log).records).toHaveLength(2);
    expect(committed(log)).toEqual(["T1"]);
    expect(redo(ZERO, log, 0)).toEqual({
      pages: { A: { value: 1, lsn: 1 }, B: { value: 0, lsn: 0 } },
      applied: 1,
    });
  });

  it("skips records the page already has and records before the redo point", () => {
    let log = emptyLog;
    ({ log } = append(log, { kind: "update", tx: "T1", page: "A", value: 1 }));
    ({ log } = append(log, { kind: "update", tx: "T2", page: "B", value: 2 }));
    log = flush(log);
    const disk: Pages = { A: { value: 1, lsn: 1 }, B: { value: 0, lsn: 0 } };
    expect(redo(disk, log, 0).applied).toBe(1);
    expect(redo(ZERO, log, 2)).toEqual({
      pages: { A: { value: 0, lsn: 0 }, B: { value: 2, lsn: 2 } },
      applied: 1,
    });
  });
});
