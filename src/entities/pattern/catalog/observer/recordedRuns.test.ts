import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/observer/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/observer/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
/** key=value pairs of one row, values kept as strings. */
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), pair.slice(eq + 1)];
      }),
  );

describe("observer recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.node).toBe(RECORDED.node);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
  });

  it("records what orders depends on in every state", () => {
    for (const [key, row] of [
      ["shape_direct-before", RECORDED.shape.directBefore],
      ["shape_direct-after", RECORDED.shape.directAfter],
      ["shape_observer-before", RECORDED.shape.observerBefore],
      ["shape_observer-after", RECORDED.shape.observerAfter],
    ] as const)
      expect(fields(key), key).toEqual({
        orders_deps: String(row.deps.length),
        orders_calls: String(row.calls),
        wiring_subscribes: String(row.subscribes),
        list: row.deps.join(","),
      });
  });

  it("records the diff of adding the invoice dependent", () => {
    for (const variant of ["direct", "observer"] as const)
      expect(fields(`change_${variant}`).list).toBe(
        RECORDED.change[variant].map((d) => `${d.file}:+${d.added}-${d.removed}`).join(","),
      );
  });

  it("passes go vet and go test in every state", () => {
    for (const state of ["direct-before", "direct-after", "observer-before", "observer-after"])
      expect(meta[`test_${state}`], state).toBe("PASS");
  });

  it("records depguard per state", () => {
    expect(meta.depguard_config_verify).toBe("OK");
    for (const [key, issues] of [
      ["depguard_direct-before", RECORDED.depguard.directBefore],
      ["depguard_direct-after", RECORDED.depguard.directAfter],
      ["depguard_observer-before", RECORDED.depguard.observerBefore],
      ["depguard_observer-after", RECORDED.depguard.observerAfter],
    ] as const)
      expect(meta[key], key).toBe(`exit=${issues > 0 ? 1 : 0} issues=${issues}`);
  });

  it("records the forgotten unsubscribe", () => {
    const { lapsed } = RECORDED;
    for (const [key, row] of [
      ["lapsed_forgotten", lapsed.forgotten],
      ["lapsed_off", lapsed.off],
      ["lapsed_subject-signal", lapsed.subjectSignal],
    ] as const)
      expect(fields(key), key).toEqual({
        listeners: String(row.listeners),
        heap_growth_mib: row.heapGrowthMib.toFixed(1),
        warnings: String(row.warnings),
        warned_at: String(row.warnedAt),
        max_listeners: String(lapsed.maxListeners),
      });
    expect(meta.pitfalls_stderr_warning).toBe("1");
  });

  it("records the slow observer", () => {
    for (const variant of ["sync", "deferred"] as const) {
      const row = fields(`slow_${variant}`);
      expect(row.emit_ms_median, variant).toBe(RECORDED.slow[variant].emitMs.toFixed(2));
      expect(row.order, variant).toBe(RECORDED.slow[variant].order.join(","));
    }
  });

  it("records the throwing observer", () => {
    const { throws } = RECORDED;
    expect(meta.throws_eventemitter).toBe(
      `called=${throws.eventEmitter.called.join(",")} caller_caught=1 uncaught=0`,
    );
    expect(meta.throws_eventtarget).toBe(
      `called=${throws.eventTarget.called.join(",")} caller_caught=0 uncaught=1`,
    );
    expect(meta.throws_subject).toBe(
      `called=${throws.subject.called.join(",")} delivered=${throws.subject.delivered} errors=${throws.subject.errors}`,
    );
  });
});
