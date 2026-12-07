import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import raw from "@/snippets/strategy/service-config.json?raw";

/*
 * research/verify/strategy/run.sh hands this file to grpc-go 1.83.2 as a channel's default
 * service config (grpc.NewClient with WithDefaultServiceConfig), which parses and validates it.
 * loadBalancingConfig names the LB policy, a strategy, by its registered name: per the
 * LoadBalancingConfig comment in grpc-proto's service_config.proto, clients go through the list
 * in order, stop at the first policy they support, and treat a list with no supported policy as
 * an invalid config. The retryPolicy keys are the ones the gRPC retry guide lists
 * (https://grpc.io/docs/guides/retry/).
 */
const config = JSON.parse(raw);
const results = readFileSync(
  resolve(process.cwd(), "evidence/verify/strategy/results.tsv"),
  "utf8",
);

describe("strategy service-config.json", () => {
  it("names LB policies in order of preference", () => {
    expect(config.loadBalancingConfig.map((entry: object) => Object.keys(entry))).toEqual([
      ["least_request_experimental"],
      ["round_robin"],
    ]);
  });

  it("uses only the retryPolicy keys the gRPC retry guide lists", () => {
    const policy = config.methodConfig[0].retryPolicy;
    expect(Object.keys(policy).toSorted()).toEqual(
      [
        "backoffMultiplier",
        "initialBackoff",
        "maxAttempts",
        "maxBackoff",
        "retryableStatusCodes",
      ].toSorted(),
    );
  });

  it("was accepted by grpc-go, which rejected a list naming only an unregistered policy", () => {
    expect(results).toContain("grpc_go\tv1.83.2");
    expect(results).toContain("grpc_config\tok");
    expect(results).toMatch(/grpc_unknown\terror=.*no supported policies found in config/);
    expect(results).toContain("least_request_experimental=false");
    expect(results).toContain("grpc_registry_with_import\tleast_request_experimental=true");
  });
});
