import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/fail-fast/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/fail-fast/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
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
const list = (values: readonly (string | number)[]) => values.join(",");

describe("fail-fast recorded runs match results.tsv", () => {
  it("records the date, versions and a passing lab", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
    expect(meta.test).toBe("PASS");
  });

  it("records the lazy and the strict start-up", () => {
    const { urlParse, strict, lazy } = RECORDED.startup;
    expect(fields("startup_url_parse")).toEqual({
      err: urlParse.err,
      scheme: `"${urlParse.scheme}"`,
      host: `"${urlParse.host}"`,
    });
    expect(fields("startup_strict")).toEqual({
      runs: String(strict.runs),
      exit: String(strict.exit),
      median_ms: String(strict.medianMs),
      listened: String(strict.listened),
      names_var: String(strict.namesVar),
    });
    expect(meta.startup_strict_message).toBe(strict.message);
    expect(fields("startup_lazy").ready).toBe(String(lazy.ready));
    expect(fields("startup_lazy_trace")).toEqual({
      requests: String(lazy.requests),
      ok: String(lazy.ok),
      failed: String(lazy.failed),
      refunds: String(lazy.refunds),
      first_fail: String(lazy.firstFail),
      ok_before_first: String(lazy.okBeforeFirst),
      names_var: String(lazy.namesVar),
      fail_at: list(lazy.failAt),
    });
    expect(meta.startup_lazy_message).toBe(lazy.message);
    expect(fields("startup_strict_valid").ready).toBe("true");
  });

  it("records where the bad discount rate failed", () => {
    const { nocheck, clamp, checked } = RECORDED.order;
    expect(fields("order_nocheck")).toEqual({
      loaded: "true",
      billed: String(nocheck.billed),
      panicked: String(nocheck.panicked),
      config_in_stack: String(nocheck.configInStack),
      pricing_in_stack: String(nocheck.pricingInStack),
      names_var: String(nocheck.namesVar),
      frames: list(nocheck.frames),
    });
    expect(meta.order_nocheck_message).toBe(nocheck.message);
    expect(fields("order_clamp")).toEqual({
      loaded: "true",
      billed: String(clamp.billed),
      negative: String(clamp.negative),
      errors: String(clamp.errors),
      lowest: String(clamp.lowest),
    });
    expect(fields("order_checked")).toEqual({
      loaded: String(checked.loaded),
      billed: String(checked.billed),
      names_var: String(checked.namesVar),
    });
    expect(meta.order_checked_message).toBe(checked.message);
  });

  it("records the availability with a required and an optional exporter", () => {
    const { strict, tolerant, dialError } = RECORDED.cost;
    expect(fields("cost_strict")).toEqual({
      requests: String(strict.requests),
      served: String(strict.served),
      failed: String(strict.failed),
      availability: strict.availability.toFixed(1),
      flush_errors: String(strict.flushErrors),
      restarts: String(strict.restarts),
      stopped_at: String(strict.stoppedAt),
      back_at: String(strict.backAt),
    });
    expect(fields("cost_tolerant")).toMatchObject({
      requests: String(tolerant.requests),
      served: String(tolerant.served),
      failed: String(tolerant.failed),
      availability: tolerant.availability.toFixed(1),
      flush_errors: String(tolerant.flushErrors),
      restarts: String(tolerant.restarts),
    });
    expect(meta.cost_strict_dial_error).toBe(dialError);
    expect(meta.cost_tolerant_dial_error).toBe(dialError);
  });

  it("records what errcheck reported", () => {
    const { dropped, checked, droppedDefaults } = RECORDED.errcheck;
    expect(meta.errcheck_config_verify).toBe("OK");
    for (const [key, row] of [
      ["errcheck_dropped", dropped],
      ["errcheck_checked", checked],
      ["errcheck_dropped-defaults", droppedDefaults],
    ] as const)
      expect(fields(key), key).toEqual({
        exit: String(row.exit),
        issues: String(row.calls.length),
        calls: list(row.calls),
      });
  });
});
