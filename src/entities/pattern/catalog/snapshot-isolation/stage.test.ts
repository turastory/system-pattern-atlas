import { describe, expect, it } from "vitest";

import {
  firstError,
  outcomeOf,
  type Database,
  type RecordedRun,
} from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  runFor,
  type Level,
  type Scenario,
} from "@/entities/pattern/catalog/snapshot-isolation/simulation";
import {
  activeHops,
  endOf,
  liveOutcome,
  outcomeTone,
  rowsTouched,
  storeAt,
  visibleValue,
  waitSpans,
  type StoreView,
} from "@/entities/pattern/catalog/snapshot-isolation/stage";
import { VERIFIED } from "@/entities/pattern/catalog/snapshot-isolation/verifiedRuns";

const run = (db: Database, transactionIsolation: Level, scenario: Scenario) =>
  runFor({ db, transactionIsolation, scenario });

const label = (recorded: RecordedRun) =>
  `${recorded.db} ${recorded.isolation} ${recorded.scenario}`;

/** The newest committed value of every row, as results.tsv writes the final state. */
function committedState(store: StoreView): string {
  return store.rows
    .map(({ name, versions }) => {
      const committed = versions
        .filter((version) => version.committedAt !== null)
        .toSorted((left, right) => (left.committedAt ?? 0) - (right.committedAt ?? 0));
      return `${name}=${committed.at(-1)?.value}`;
    })
    .join(",");
}

const readerOf = (store: StoreView, session: string, row = "x") => {
  const reader = store.readers.find((item) => item.session === session && item.row === row);
  if (!reader) return null;
  return store.rows.find((item) => item.name === row)?.versions[reader.version] ?? null;
};

describe("snapshot isolation stage matches every recorded run", () => {
  it("ends with the rows recorded and nothing uncommitted or locked", () => {
    for (const recorded of VERIFIED.runs) {
      const end = storeAt(recorded, recorded.steps.length);
      expect(committedState(end), label(recorded)).toBe(recorded.final.state);
      const versions = end.rows.flatMap((row) => row.versions);
      expect(
        versions.filter((version) => version.status === "uncommitted" || version.mark === "locked"),
        label(recorded),
      ).toEqual([]);
      // Only a transaction the database rolled back keeps a tag, on the snapshot it read from.
      for (const reader of end.readers) expect(reader.aborted, label(recorded)).toBe(true);
    }
  });

  it("puts every reader on the version its recorded SELECT returned", () => {
    let reads = 0;
    for (const recorded of VERIFIED.runs)
      recorded.steps.forEach((step, index) => {
        if (step.action !== "read" || step.result !== "ok") return;
        reads += 1;
        const at = step.finishedAtStep ?? index + 1;
        expect(
          visibleValue(recorded, step.session, at, rowsTouched(recorded, step)),
          `${label(recorded)} step ${index + 1}`,
        ).toBe(step.value);
      });
    expect(reads).toBe(80);
  });

  it("ends red exactly when the recorded run shows the anomaly, amber when it was rejected", () => {
    for (const recorded of VERIFIED.runs) {
      const tone = outcomeTone(endOf(recorded));
      if (recorded.final.anomaly) expect(tone, label(recorded)).toBe("fail");
      else if (firstError(recorded)) expect(tone, label(recorded)).toBe("block");
      else expect(tone, label(recorded)).toBe("on");
    }
  });
});

describe("snapshot isolation stage states", () => {
  it("PostgreSQL REPEATABLE READ: T2 reads 10 from its snapshot, waits on T1's 11, then gets 40001", () => {
    const pg = run("postgresql", "REPEATABLE READ", "update-conflict-commit");
    expect(readerOf(storeAt(pg, 5), "T2")).toMatchObject({ value: 10, session: null });
    expect(liveOutcome(pg, 6)).toEqual({ kind: "waiting", session: "T2" });
    expect(storeAt(pg, 6).rows[0]?.versions[1]).toMatchObject({ value: 11, mark: "locked" });
    expect(waitSpans(pg, 6, 0.5)).toEqual([{ session: "T2", from: 6, to: 6.5, open: true }]);
    expect(activeHops(pg, 6).map((hop) => [hop.index, hop.waiting])).toEqual([[5, true]]);
    expect(liveOutcome(pg, 7)).toEqual({
      kind: "first-updater",
      session: "T2",
      code: "40001",
      afterWait: true,
    });
    expect(readerOf(storeAt(pg, 8), "T2")).toMatchObject({ value: 10, session: null });
    expect(storeAt(pg, 7).rows[0]?.versions[1]).toMatchObject({
      value: 11,
      session: "T1",
      committedAt: 7,
      mark: "conflict",
    });
    expect(
      liveOutcome(run("postgresql", "REPEATABLE READ", "update-after-commit"), 7),
    ).toMatchObject({ kind: "first-updater", afterWait: false });
  });

  it("InnoDB REPEATABLE READ lets both commit: the lost update stays red", () => {
    const my = run("mysql", "REPEATABLE READ", "update-conflict-commit");
    expect(outcomeOf(my)).toBe("anomaly");
    expect(liveOutcome(my, 8)).toEqual({ kind: "lost", state: "x=11" });
    expect(storeAt(my, 8).rows[0]?.versions.at(-1)).toMatchObject({ session: "T2", mark: "lost" });
    expect(liveOutcome(run("mysql", "SERIALIZABLE", "update-conflict-commit"), 6)).toEqual({
      kind: "deadlock",
      session: "T2",
      code: "1213",
    });
  });

  it("keeps T1 on the version committed before its first read at REPEATABLE READ", () => {
    for (const db of ["postgresql", "mysql"] as const) {
      const rr = run(db, "REPEATABLE READ", "snapshot-start");
      expect(
        storeAt(rr, 4).readers.some((item) => item.session === "T1"),
        db,
      ).toBe(false);
      expect(readerOf(storeAt(rr, 9), "T1"), db).toMatchObject({ value: 11, session: "T2" });
      expect(liveOutcome(rr, 10), db).toEqual({ kind: "repeatable", reads: ["11", "11"] });
      const rc = run(db, "READ COMMITTED", "snapshot-start");
      expect(readerOf(storeAt(rc, 9), "T1"), db).toMatchObject({ value: 12, session: "T3" });
      expect(liveOutcome(rc, 10), db).toEqual({ kind: "non-repeatable", reads: ["11", "12"] });
    }
  });

  it("adds 1 to the value the writer builds on for v = v + 1", () => {
    const rc = run("postgresql", "READ COMMITTED", "increment-conflict");
    expect(storeAt(rc, 7).rows[0]?.versions.map((version) => version.value)).toEqual([10, 11, 12]);
    expect(liveOutcome(rc, 9)).toEqual({ kind: "both", state: "x=12" });
  });

  it("shows the read-only anomaly and PostgreSQL SERIALIZABLE's rejection of it", () => {
    const rr = run("postgresql", "REPEATABLE READ", "read-only-anomaly");
    expect(readerOf(storeAt(rr, 8), "T3", "y")).toMatchObject({ value: 20 });
    expect(readerOf(storeAt(rr, 8), "T2", "y")).toMatchObject({ value: 0 });
    expect(liveOutcome(rr, 11)).toEqual({
      kind: "read-only",
      printed: "x=0,y=20",
      state: "x=-11,y=20",
    });
    expect(liveOutcome(run("postgresql", "SERIALIZABLE", "read-only-anomaly"), 10)).toEqual({
      kind: "serialization",
      session: "T2",
      code: "40001",
    });
  });
});
