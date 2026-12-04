import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  HISTORIES,
  phaseAt,
  runTimeAt,
  SCENE_TIMING,
  THUMBNAIL_HISTORY,
  THUMBNAIL_SCENARIO,
  verdictOf,
  type HistoryId,
} from "@/entities/pattern/catalog/linearizability/simulation";
import {
  ETCD_TIMEOUT_MESSAGE,
  VERIFIED,
} from "@/entities/pattern/catalog/linearizability/verifiedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const read = (file: string) => {
  const [header = [], ...lines] = readFileSync(
    resolve(process.cwd(), "evidence/verify/linearizability", file),
    "utf8",
  )
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
};

describe("linearizability recorded runs match the evidence files", () => {
  const rows = [...read("postgres-results.tsv"), ...read("etcd-results.tsv")];

  it("copies every recorded op exactly", () => {
    for (const op of VERIFIED.ops) {
      const row = rows.find((item) => item.run_id === op.runId && item.step === op.step);
      expect(row, `${op.runId} ${op.step}`).toBeDefined();
      expect(row).toMatchObject({
        session: op.session,
        node: op.node,
        statement: op.statement,
        result: op.result,
        value: op.value,
      });
      expect(Number(row?.invoked_ms)).toBe(op.invokedMs);
      expect(Number(row?.responded_ms)).toBe(op.respondedMs);
    }
  });

  it("copies the loop summaries and the paused commit", () => {
    for (const [name, loop] of Object.entries(VERIFIED.loops)) {
      const summary = rows.find(
        (row) => row.run_id === `postgresql/${name}` && row.step === "summary",
      );
      expect(summary?.value, name).toBe(`${loop.stale}/${loop.iterations}`);
      expect(summary?.note, name).toContain(`write_median_ms=${loop.writeMedianMs.toFixed(3)}`);
    }
    const paused = rows.find((row) => row.run_id === "postgresql/remote-apply-paused");
    expect(Number(paused?.invoked_ms)).toBe(VERIFIED.paused.invokedMs);
    expect(Number(paused?.responded_ms)).toBe(VERIFIED.paused.respondedMs);
    expect(paused?.note).toContain(`unpaused_at_ms=${VERIFIED.paused.unpausedAtMs.toFixed(3)}`);
  });

  it("records the versions and the etcd timeout", () => {
    expect(rows[0]?.date).toBe(VERIFIED.date);
    expect(rows.find((row) => row.run_id === "postgresql/async")?.server_version).toMatch(
      new RegExp(`^${VERIFIED.postgres.version} `),
    );
    expect(rows.find((row) => row.run_id === "etcd/partition")?.server_version).toBe(
      `etcd Version: ${VERIFIED.etcd.version}`,
    );
    expect(rows.find((row) => row.run_id === "etcd/partition" && row.step === "6")?.note).toBe(
      ETCD_TIMEOUT_MESSAGE,
    );
  });
});

describe("linearizability histories", () => {
  const verdicts = Object.fromEntries(
    Object.keys(HISTORIES).map((id) => [id, verdictOf(HISTORIES[id as HistoryId])]),
  ) as Record<HistoryId, ReturnType<typeof verdictOf>>;

  it("judges each history as the story tells it", () => {
    expect(
      Object.fromEntries(
        Object.entries(verdicts).map(([id, verdict]) => [id, verdict.linearizable]),
      ),
    ).toEqual({
      model: true,
      replica: false,
      remoteApply: true,
      etcdLinearizable: true,
      etcdSerializable: false,
      serializable: false,
    });
  });

  it("marks the reads that began after a finished write and missed it", () => {
    expect([...verdicts.replica.stale]).toEqual(["postgresql/async-batch#1.read"]);
    expect([...verdicts.etcdSerializable.stale]).toEqual(["etcd/partition#5"]);
    expect([...verdicts.serializable.stale]).toEqual(["postgresql/serializable#4"]);
    expect(verdicts.model.stale.size).toBe(0);
  });

  it("places each linearization point inside its bar, in order", () => {
    for (const id of ["model", "remoteApply", "etcdLinearizable"] as const) {
      const history = HISTORIES[id];
      const points = [...verdicts[id].points.entries()];
      expect(points.length, id).toBeGreaterThan(0);
      points.forEach(([opId, at], index) => {
        const item = history.ops.find((op) => op.id === opId)!;
        expect(at, `${id} ${opId}`).toBeGreaterThanOrEqual(item.invokedAt);
        expect(at, `${id} ${opId}`).toBeLessThanOrEqual(item.respondedAt);
        if (index > 0) expect(at).toBeGreaterThanOrEqual(points[index - 1]![1]);
      });
    }
    // In the model B's first read takes effect before A's write: it may return 0.
    expect(verdicts.model.points.get("r1")! < verdicts.model.points.get("w1")!).toBe(true);
  });

  it("leaves the failed etcd read out of the check", () => {
    const failed = HISTORIES.etcdLinearizable.ops.find((op) => op.failed);
    expect(failed?.respondedAt).toBeGreaterThan(3000 + failed!.invokedAt - 100);
    expect(verdicts.etcdLinearizable.points.has(failed!.id)).toBe(false);
  });

  it("keeps every op inside the drawn window", () => {
    for (const history of Object.values(HISTORIES))
      for (const op of history.ops) {
        expect(op.invokedAt, `${history.id} ${op.id}`).toBeGreaterThanOrEqual(history.startMs);
        expect(op.respondedAt, `${history.id} ${op.id}`).toBeLessThanOrEqual(history.endMs);
      }
  });

  it("plays the run over the scene time and holds the end", () => {
    const history = HISTORIES.replica;
    expect(runTimeAt(history, 0)).toBe(history.startMs);
    expect(runTimeAt(history, SCENE_TIMING.playMs + 500)).toBe(history.endMs);
    const read = history.ops[1]!;
    expect(phaseAt(read, read.invokedAt - 0.001)).toBe("pending");
    expect(phaseAt(read, read.respondedAt)).toBe("done");
  });

  it("loops the thumbnail on the stale replica read", () => {
    expect(THUMBNAIL_HISTORY).toBe("replica");
    expect(THUMBNAIL_SCENARIO.periodMs).toBe(6_000);
    expect(THUMBNAIL_SCENARIO.stillAtMs).toBeGreaterThan(THUMBNAIL_SCENARIO.playMs);
  });
});
