import { describe, expect, it } from "vitest";

import {
  dumpFiles,
  queryStep,
  runRunbook,
  singleValue,
  usedPercent,
  type PromVector,
  type RunbookStep,
} from "@/snippets/runbook/runbook";

const vector = (...values: number[]): PromVector => ({
  resultType: "vector",
  result: values.map((value) => ({ metric: {}, value: [0, String(value)] })),
});

function clock() {
  let t = 0;
  return () => (t += 1000);
}

const step = (id: string, ok: boolean): RunbookStep => ({
  id,
  kind: "check",
  title: id,
  run: async () => ({ ok, detail: id }),
});

describe("runbook runner", () => {
  it("stops at the first failed step and runs nothing after it", async () => {
    let deleted = false;
    const report = await runRunbook(
      [
        step("confirm", true),
        step("df", false),
        {
          id: "delete",
          kind: "action",
          title: "",
          run: async () => ((deleted = true), { ok: true, detail: "" }),
        },
      ],
      clock(),
    );
    expect(report.outcome).toBe("stopped");
    expect(report.stoppedAt).toBe("df");
    expect(report.steps.map((record) => record.id)).toEqual(["confirm", "df"]);
    expect(deleted).toBe(false);
  });

  it("turns a thrown error into a failed step", async () => {
    const report = await runRunbook(
      [{ id: "x", kind: "action", title: "", run: async () => Promise.reject(new Error("boom")) }],
      clock(),
    );
    expect(report.steps[0]).toMatchObject({ ok: false, detail: "boom" });
  });

  it("reads an empty answer as a failed check, not as zero", async () => {
    expect(singleValue("q", vector()).ok).toBe(false);
    expect(singleValue("q", vector(1, 2)).ok).toBe(false);
    expect(singleValue("q", vector(4.8))).toMatchObject({ ok: true, value: 4.8 });
    const stale = queryStep(
      "confirm",
      "",
      "sum(rate(app_write_errors_total[1m]))",
      async () => vector(),
      (v) => v > 0,
    );
    const result = await stale.run();
    expect(result.ok).toBe(false);
    expect(result.detail).toContain("no series");
  });

  it("reads df and du output", () => {
    const df =
      "Filesystem 1K-blocks Used Available Use% Mounted on\ntmpfs 4096 4096 0 100% /data\n";
    expect(usedPercent(df)).toBe(100);
    expect(usedPercent("nothing")).toBeNaN();
    const du = "12\t/data/records.log\n4080\t/data/core.1765.dump\n4096\t/data\n";
    expect(dumpFiles(du)).toEqual(["/data/core.1765.dump"]);
  });
});
