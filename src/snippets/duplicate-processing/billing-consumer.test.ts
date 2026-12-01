import { describe, expect, it } from "vitest";

import { pollBudgetFits } from "@/snippets/duplicate-processing/billing";
import source from "@/snippets/duplicate-processing/billing-consumer.properties?raw";
import { CONSUMER_KEYS, unknownKeys } from "@/snippets/delivery-semantics/kafkaClientKeys";

/** Java .properties as this file uses it: key=value lines, # comments. */
function parseProperties(text: string): Record<string, string> {
  const entries = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const at = line.indexOf("=");
      return [line.slice(0, at), line.slice(at + 1)] as const;
    });
  return Object.fromEntries(entries);
}

const config = parseProperties(source);

// research/verify/duplicate-processing/run.sh also starts a console consumer from this file
// against Kafka 4.1.1 (no ConfigException) and checks that max.poll.records=0 is rejected.
describe("billing-consumer.properties", () => {
  it("uses only names KafkaConsumer accepts (ConsumerConfig.configNames(), kafka-clients 4.1.1)", () => {
    expect(unknownKeys(Object.keys(config))).toEqual([]);
    expect(Object.keys(config).every((key) => CONSUMER_KEYS.has(key))).toBe(true);
  });

  it("commits from the loop, not on a timer", () => {
    expect(config["enable.auto.commit"]).toBe("false");
  });

  it("fits a batch of the slowest charges inside max.poll.interval.ms", () => {
    // The comment's budget: 50 records x 3 s payment timeout = 150 s < 300 s.
    expect(
      pollBudgetFits({
        maxPollRecords: Number(config["max.poll.records"]),
        slowestRecordMs: 3000,
        maxPollIntervalMs: Number(config["max.poll.interval.ms"]),
      }),
    ).toBe(true);
    expect(config["session.timeout.ms"]).toBe("45000");
  });
});
