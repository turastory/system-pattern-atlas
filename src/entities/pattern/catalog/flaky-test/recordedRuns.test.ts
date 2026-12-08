import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/flaky-test/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const read = (file: string) =>
  Object.fromEntries(
    readFileSync(resolve(process.cwd(), `evidence/verify/flaky-test/${file}`), "utf8")
      .trim()
      .split("\n")
      .map((line) => {
        const tab = line.indexOf("\t");
        return [line.slice(0, tab), line.slice(tab + 1)];
      }),
  ) as Record<string, string>;
const results = read("results.tsv");
const retry = read("retry.tsv");
const pairs = (value: string): Record<string, string> =>
  Object.fromEntries(
    value
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => pair.split("=") as [string, string]),
  );

const TS_KEYS = {
  timing: "timing_finishes_the_export",
  portA: "port_serves_a_request_on_port_4318_a",
  portB: "port_serves_a_request_on_port_4318_b",
  random: "random_formats_a_6_character_code",
  retryPlain: "retry_picks_a_replica",
  order: "order_starts_with_no_coupons",
} as const;

describe("flaky-test recorded runs match results.tsv and retry.tsv", () => {
  it("records the date and versions", () => {
    expect(results.date).toBe(RECORDED.date);
    expect(results.node).toBe(RECORDED.node);
    expect(results.go).toBe(RECORDED.goVersion);
    expect(results.vitest).toBe(RECORDED.vitest);
    expect(results.cpu).toBe(RECORDED.cpu);
    expect(results.actionlint).toBe(RECORDED.actionlint);
    expect(Number(results.runs)).toBe(RECORDED.runs);
  });

  it("counts failures per vitest test before the fixes", () => {
    for (const [batch, key] of [
      ["beforeDefault", "ts_before_default"],
      ["beforeShuffle", "ts_before_shuffle"],
    ] as const) {
      const row = pairs(results[key] ?? "");
      const recorded = RECORDED.ts[batch];
      expect(Number(row.runs), key).toBe(recorded.runs);
      expect(Number(row.failed_runs), key).toBe(recorded.failedRuns);
      for (const [name, column] of Object.entries(TS_KEYS))
        expect(Number(row[column]), `${key} ${name}`).toBe(
          recorded.tests[name as keyof typeof TS_KEYS],
        );
      expect(Number(row.retry_picks_a_replica_retry_2), key).toBe(RECORDED.retryTwoFailed[batch]);
    }
  });

  it("has no failed run after the fixes", () => {
    const row = pairs(results.ts_after_shuffle ?? "");
    expect(Number(row.runs)).toBe(RECORDED.ts.afterShuffle.runs);
    expect(Number(row.failed_runs)).toBe(RECORDED.ts.afterShuffle.failedRuns);
    for (const [column, value] of Object.entries(row))
      if (column !== "runs") expect(Number(value), column).toBe(0);
  });

  it("counts Go failures as failed/runs", () => {
    for (const [batch, key] of [
      ["beforeCount", "go_before_count"],
      ["beforeSleep", "go_before_sleep"],
      ["beforeShuffle", "go_before_shuffle"],
      ["after", "go_after"],
    ] as const) {
      const expected = Object.entries(RECORDED.go[batch])
        .map(([test, r]) => `${test}=${r.failed}/${r.runs}`)
        .join(" ");
      expect(results[key], key).toBe(expected);
    }
  });

  it("records the attempts of the retried test", () => {
    expect(Number(retry.runs)).toBe(RECORDED.retry.runs);
    expect(Number(retry.recorded)).toBe(RECORDED.retry.runs);
    expect(retry.attempts).toBe(
      Object.entries(RECORDED.retry.attempts)
        .filter(([, count]) => count > 0)
        .map(([attempts, count]) => `${attempts}:${count}`)
        .join(","),
    );
    expect(Number(retry.plain_failed)).toBe(RECORDED.retry.plainFailed);
    expect(Number(retry.retried_failed)).toBe(RECORDED.retry.retriedFailed);
    const later = (RECORDED.retry.attempts[2] ?? 0) + (RECORDED.retry.attempts[3] ?? 0);
    expect(RECORDED.retry.retriedPassed).toBe(later - RECORDED.retry.retriedFailed);
  });
});
