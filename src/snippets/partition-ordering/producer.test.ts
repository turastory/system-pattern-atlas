import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import source from "@/snippets/partition-ordering/producer.properties?raw";

/*
 * research/verify/partition-ordering/run.sh loads this file with kafka-clients 4.1.1's own
 * ProducerConfig (CheckProducerConfig.java), which knows every key and runs the idempotence
 * checks, and produces every record of the run with it. results.tsv records the values it read.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/partition-ordering/results.tsv");
const recorded = new Map(
  readFileSync(RESULTS, "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([scenario]) => scenario === "config")
    .map(([, key, value]) => [key ?? "", value ?? ""]),
);
const config = Object.fromEntries(
  source
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
);

describe("producer.properties", () => {
  it("is what kafka-clients 4.1.1 read, key for key", () => {
    for (const [key, value] of Object.entries(config)) expect(recorded.get(key)).toBe(value);
  });

  it("keeps the built-in key-hash partitioner", () => {
    expect(config["partitioner.class"]).toBeUndefined();
    expect(recorded.get("partitioner.class")).toBe("null");
  });

  it("keeps retries from reordering a partition: idempotence on, at most 5 in flight", () => {
    expect(config["enable.idempotence"]).toBe("true");
    expect(config.acks).toBe("all");
    expect(Number(config["max.in.flight.requests.per.connection"])).toBeLessThanOrEqual(5);
    expect(recorded.get("refuses-6-in-flight")).toContain("at most 5");
  });
});
