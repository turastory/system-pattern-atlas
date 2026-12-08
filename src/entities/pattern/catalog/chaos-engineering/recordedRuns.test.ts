import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED, RUNS } from "@/entities/pattern/catalog/chaos-engineering/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/chaos-engineering/results.tsv"), "utf8")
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
const snake = (name: string) =>
  name
    .replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)
    .replace(/\d+/g, (digits) => `_${digits}`);

describe("chaos-engineering recorded runs match results.tsv", () => {
  it("records the date, versions and passing, repeatable runs", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.lab_test).toBe("PASS");
    expect(meta.lab_same_on_cpu4).toBe("true");
    expect(meta.lab_deterministic).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.snippet_go_test).toBe("count=10 cpu=1,2,4 PASS");
  });

  it("records the lab configuration", () => {
    const c = RECORDED.config;
    expect(fields("config")).toEqual({
      seconds: String(c.seconds),
      rps: String(c.rps),
      users: String(c.users),
      percent: String(c.percent),
      delay_ms: String(c.delayMs),
      timeout_fix_ms: String(c.timeoutFixMs),
      pool: String(c.pool),
      client_timeout_ms: String(c.clientTimeoutMs),
      steady_min_success: c.steadyMinSuccess.toFixed(3),
      steady_max_p99_ms: String(c.steadyMaxP99Ms),
      check_every_s: String(c.checkEveryS),
      abort_min_success: c.abortMinSuccess.toFixed(2),
      failure_threshold: String(c.failureThreshold),
    });
  });

  it.each(Object.entries(RUNS))("records run %s", (name, run) => {
    const rate = (ok: number, n: number) => (n === 0 ? 1 : ok / n).toFixed(4);
    expect(fields(`run_${snake(name)}`)).toEqual({
      exp_n: String(run.experiment.requests),
      exp_ok: String(run.experiment.ok),
      exp_success: rate(run.experiment.ok, run.experiment.requests),
      exp_p99_ms: String(run.experiment.p99Ms),
      exp_fallbacks: String(run.experiment.fallbacks),
      ctl_n: String(run.control.requests),
      ctl_ok: String(run.control.ok),
      ctl_success: rate(run.control.ok, run.control.requests),
      ctl_p99_ms: String(run.control.p99Ms),
      all_n: String(run.all.requests),
      all_failed: String(run.all.failed),
      all_success: rate(run.all.requests - run.all.failed, run.all.requests),
      all_p99_ms: String(run.all.p99Ms),
      max_queue: String(run.maxQueue),
      aborted_at_s: String(run.abortedAtS),
      first_fail_ms: String(run.firstFailMs),
      verdict: run.verdict,
    });
  });

  it("records the monitor's checks until the abort", () => {
    const checks = RECORDED.checks.map((c) => `${c.second}:${c.ok}/${c.finished}`).join(",");
    expect(meta.checks_latency_bug_5_abort).toBe(checks);
    expect(meta.checks_blackhole_bug_5_abort).toBe(checks);
  });

  it("records what kubeconform said", () => {
    expect(meta.kubeconform).toBe(RECORDED.kubeconform);
    expect(meta.schema_crd_url).toContain(`/chaos-mesh/${RECORDED.chaosMesh}/manifests/crd.yaml`);
    expect(meta.kubeconform_workflow).toBe("exit=0 Valid=1 Invalid=0 Errors=0");
    for (const broken of RECORDED.validation.broken) {
      const row = meta[`kubeconform_${broken.name}`] ?? "";
      expect(row, broken.name).toMatch(/^exit=1 /);
      expect(fields(`kubeconform_${broken.name}`).at, broken.name).toBe(broken.path);
    }
  });
});
