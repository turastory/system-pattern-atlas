import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  type ModelRunName,
} from "@/entities/pattern/catalog/synchronous-io/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = new Map(
  readFileSync(resolve(process.cwd(), "evidence/verify/synchronous-io/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const [key, ...rest] = line.split("\t");
      return [key!, rest.join("\t")] as const;
    }),
);
const value = (key: string): string => {
  const row = rows.get(key);
  if (row === undefined) throw new Error(`no row ${key}`);
  return row;
};
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    value(key)
      .split(" ")
      .map((pair) => {
        const at = pair.indexOf("=");
        return [pair.slice(0, at), Number(pair.slice(at + 1))];
      }),
  );

describe("synchronous-io recorded runs match results.tsv", () => {
  it("records the date, versions, machine and checks", () => {
    expect(value("date")).toBe(RECORDED.date);
    expect(value("go")).toBe(RECORDED.goVersion);
    expect(value("cpu")).toBe(RECORDED.cpu);
    expect(Number(value("somaxconn"))).toBe(RECORDED.somaxconn);
    expect(value("model_test")).toBe("PASS");
    expect(value("snippet_go_test")).toBe("count=10 cpu=1,2,4 PASS");
    const { threadsMax, cpuMs, ioMs, durationMs, clientTimeoutMs, seed } = RECORDED.config;
    expect(fields("model_config")).toEqual({
      threads_max: threadsMax,
      cpu_ms: cpuMs,
      io_ms: ioMs,
      duration_ms: durationMs,
      client_timeout_ms: clientTimeoutMs,
      seed,
    });
  });

  it.each([
    ["model_blocking_80", "blocking80"],
    ["model_async_80", "async80"],
    ["model_blocking_150", "blocking150"],
    ["model_async_150", "async150"],
  ] as [string, ModelRunName][])("copies %s", (key, name) => {
    const run = RECORDED.model[name];
    expect(fields(key)).toEqual({
      arrived: run.arrived,
      answered: run.answered,
      timed_out: run.timedOut,
      p50_ms: run.p50Ms,
      p99_ms: run.p99Ms,
      max_queued: run.maxQueued,
      mean_busy: run.meanBusy,
      peak_busy: run.peakBusy,
      answered_per_sec: run.answeredPerSec,
    });
  });

  it("copies the Go thread counts", () => {
    const { gomaxprocs, network, syscall } = RECORDED.go;
    expect(fields("go_network_wait")).toEqual({
      calls: network.calls,
      threads_before: network.threadsBefore,
      threads_during: network.threadsDuring,
      goroutines_waiting: network.goroutinesWaiting,
      gomaxprocs,
    });
    expect(fields("go_blocking_syscall")).toEqual({
      readers: syscall.readers,
      threads_before: syscall.threadsBefore,
      threads_during: syscall.threadsDuring,
      goroutines_in_syscall: syscall.goroutinesInSyscall,
      gomaxprocs,
    });
  });
});
