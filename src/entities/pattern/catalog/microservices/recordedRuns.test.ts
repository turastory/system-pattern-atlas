import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  BINARIES,
  RECORDED,
  type SlowRow,
  type TxRow,
} from "@/entities/pattern/catalog/microservices/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/microservices/results.tsv"), "utf8")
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
const slowRow = (key: string): SlowRow => {
  const row = fields(key);
  return {
    orders: Number(row.orders),
    failed: Number(row.failed),
    totalMs: Number(row.total_ms),
    maxMs: Number(row.max_ms),
    paymentCalls: Number(row.payment_calls),
    charged: Number(row.charged),
  };
};
const txRow = (key: string): TxRow => {
  const row = fields(key);
  return {
    orders: Number(row.orders),
    placed: Number(row.placed),
    reserved: Number(row.reserved),
    charged: Number(row.charged),
    leaked: Number(row.leaked),
  };
};

describe("microservices recorded runs match results.tsv", () => {
  it("records the date and versions", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go_version).toContain(RECORDED.go);
    expect(meta.sqlite_module).toBe(RECORDED.sqlite);
    expect(meta.golangci_lint).toBe(RECORDED.golangciLint);
  });

  it("copies the latency runs", () => {
    const mono = fields("latency_monolith");
    const svc = fields("latency_services");
    expect(Number(mono.p50_us)).toBe(RECORDED.latency.monolith.p50Us);
    expect(Number(mono.p99_us)).toBe(RECORDED.latency.monolith.p99Us);
    expect(Number(mono.network_calls)).toBe(RECORDED.latency.monolith.networkCalls);
    expect(Number(svc.p50_us)).toBe(RECORDED.latency.services.p50Us);
    expect(Number(svc.p99_us)).toBe(RECORDED.latency.services.p99Us);
    expect(Number(svc.network_calls)).toBe(RECORDED.latency.services.networkCalls);
    expect(Number(svc.calls_per_order)).toBe(RECORDED.latency.services.callsPerOrder);
  });

  it("copies the failure runs", () => {
    const down = fields("down_payment");
    expect(Number(down.failed)).toBe(RECORDED.down.failed);
    expect(Number(down.total_ms)).toBe(RECORDED.down.totalMs);
    expect(down.first_error).toBe(RECORDED.down.error);
    expect(slowRow("slow_no_timeout")).toEqual(RECORDED.slow.noTimeout);
    expect(slowRow("slow_timeout_300ms")).toEqual(RECORDED.slow.timeout300);
    expect(slowRow("slow_timeout_breaker")).toEqual(RECORDED.slow.breaker);
  });

  it("copies the transaction runs", () => {
    expect(txRow("tx_monolith")).toEqual(RECORDED.tx.monolith);
    expect(txRow("tx_services_no_compensation")).toEqual(RECORDED.tx.noCompensation);
    expect(txRow("tx_services_saga")).toEqual(RECORDED.tx.saga);
    expect(txRow("tx_services_saga_crash")).toEqual(RECORDED.tx.sagaCrash);
    expect(Number(fields("tx_services_saga_crash").crashed)).toBe(RECORDED.crashed);
  });

  it("copies the build and boundary runs", () => {
    for (const binary of BINARIES) {
      expect(Number(fields(`deps_${binary}`).shop_packages), binary).toBe(RECORDED.deps[binary]);
      expect(fields(`deploy_${binary}`).changed === "yes", binary).toBe(
        RECORDED.deployChanged[binary],
      );
    }
    expect(meta.depguard_config_verify).toBe("OK");
    expect(meta.depguard_shortcut).toContain(`issues=${RECORDED.depguardShortcut.issues}`);
    expect(meta.depguard_shortcut).toContain(RECORDED.depguardShortcut.message);
  });
});
