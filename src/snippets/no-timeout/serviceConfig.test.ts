import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import raw from "@/snippets/no-timeout/service-config.json?raw";

/*
 * research/verify/no-timeout/run.sh hands this file to grpc-go (grpc.WithDefaultServiceConfig)
 * inside go test, calls a gRPC server that never answers with and without it, and records the
 * results. The gRPC deadlines guide: by default gRPC does not set a deadline.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/no-timeout/results.tsv");
const config = JSON.parse(raw) as {
  methodConfig: { name: { service: string; method?: string }[]; timeout: string }[];
};

describe("no-timeout service-config.json", () => {
  it("sets a timeout for every method of the inventory service, in seconds", () => {
    const [method] = config.methodConfig;
    expect(method?.name).toEqual([{ service: "inventory.Inventory" }]);
    // google.protobuf.Duration in JSON: seconds with an "s" suffix.
    expect(method?.timeout).toMatch(/^\d+(\.\d+)?s$/);
  });

  it("was applied by grpc-go in the recorded run, and its broken copies were rejected", () => {
    const results = readFileSync(RESULTS, "utf8");
    expect(results).toContain("grpc_with_config\tDeadlineExceeded");
    expect(results).toContain("grpc_without_config\tstill_open_while_server_holds");
    expect(results).toMatch(/grpc_broken_no_unit\trejected: .*missing seconds unit/);
    expect(results).toMatch(/grpc_broken_milliseconds\trejected: /);
  });
});
