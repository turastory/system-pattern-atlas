import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED } from "@/entities/pattern/catalog/api-gateway/recordedRuns";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/api-gateway/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
/** "calls=50 s401=50 ..." as a record of numbers. */
const fields = (key: string): Record<string, number> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => /^[a-z0-9_]+=[0-9.]+$/.test(pair))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), Number(pair.slice(eq + 1))];
      }),
  );

describe("api-gateway recorded runs match results.tsv", () => {
  it("records the date, version and a valid gateway config", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.envoy_image).toBe(RECORDED.envoyImage);
    expect(meta.envoy_version).toBe(RECORDED.envoyVersion);
    expect(meta.envoy_validate).toContain("OK");
  });

  it("stops calls without a valid token at the gateway", () => {
    for (const [key, row] of [
      ["auth_no_token", RECORDED.auth.noToken],
      ["auth_wrong_key", RECORDED.auth.wrongKey],
    ] as const)
      expect(fields(key)).toEqual({
        calls: row.calls,
        s401: row.s401,
        orders_received: row.ordersReceived,
      });
    expect(meta.auth_header_spoof).toContain(`"user":"${RECORDED.auth.spoofedHeaderSeen}"`);
    expect(meta.bypass_direct).toContain(`"user":"${RECORDED.auth.bypassSeen}"`);
  });

  it("limits each user with its own bucket", () => {
    const { user42, user7 } = RECORDED.limit;
    expect(fields("ratelimit_user42")).toEqual({
      calls: user42.calls,
      s200: user42.s200,
      s429: user42.s429,
      orders_received: user42.ordersReceived,
    });
    expect(fields("ratelimit_user7")).toEqual({ calls: user7.calls, s200: user7.s200 });
    expect(Number(meta.stats_rate_limited)).toBe(user42.s429);
  });

  it("measures the extra hop and the gateway's memory", () => {
    for (const [key, row] of [
      ["hop_direct", RECORDED.hop.direct],
      ["hop_gateway", RECORDED.hop.gateway],
      ["hop_direct_again", RECORDED.hop.directAgain],
      ["hop_gateway_again", RECORDED.hop.gatewayAgain],
    ] as const) {
      expect(fields(key).p50_ms, key).toBe(row.p50Ms);
      expect(fields(key).p99_ms, key).toBe(row.p99Ms);
      expect(fields(key).errors, key).toBe(0);
    }
    expect(meta.memory_gateway).toBe(`${RECORDED.memoryMiB.gateway}MiB`);
  });

  it("measures one screen with two calls and with one aggregated call", () => {
    const { aggregate } = RECORDED;
    expect(Number(meta.netem_delay_ms)).toBe(aggregate.delayMs);
    expect(meta.netem_qdisc).toContain(`delay ${aggregate.delayMs}ms`);
    for (const [key, row] of [
      ["agg_two_calls_sequential", aggregate.sequential],
      ["agg_two_calls_parallel", aggregate.parallel],
      ["agg_one_call", aggregate.aggregated],
    ] as const) {
      expect(fields(key).p50_ms, key).toBe(row.p50Ms);
      expect(fields(key).requests_per_round, key).toBe(row.requests);
      expect(fields(key).errors, key).toBe(0);
    }
  });

  it("fails every route when the gateway stops", () => {
    expect(fields("spof_orders")).toEqual({ calls: 20, serror: RECORDED.down.ordersErrors });
    expect(fields("spof_users")).toEqual({ calls: 20, serror: RECORDED.down.usersErrors });
    expect(fields("spof_direct_orders")).toEqual({ calls: 20, s200: RECORDED.down.directOk });
  });
});
