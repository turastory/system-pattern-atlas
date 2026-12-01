import { describe, expect, it } from "vitest";

import {
  CONSUMER_KEYS,
  PRODUCER_KEYS,
  unknownKeys,
} from "@/snippets/delivery-semantics/kafkaClientKeys";
import source from "@/snippets/delivery-semantics/processor.properties?raw";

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

describe("processor.properties", () => {
  it("uses only names KafkaProducer or KafkaConsumer accept", () => {
    expect(unknownKeys(Object.keys(config))).toEqual([]);
  });

  it("catches a misspelled key, which the client would only log", () => {
    expect(unknownKeys(["isolation_level", "enable.idempotency"])).toEqual([
      "isolation_level",
      "enable.idempotency",
    ]);
  });

  it("lets the loop decide when the consumer position moves", () => {
    expect(CONSUMER_KEYS.has("enable.auto.commit")).toBe(true);
    expect(config["enable.auto.commit"]).toBe("false");
    expect(config["isolation.level"]).toBe("read_committed");
  });

  it("meets the idempotent producer's requirements", () => {
    // ProducerConfig: idempotence needs acks=all, retries > 0 and at most 5 in-flight requests.
    expect(PRODUCER_KEYS.has("transactional.id")).toBe(true);
    expect(config["enable.idempotence"]).toBe("true");
    expect(config.acks).toBe("all");
    expect(Number(config["max.in.flight.requests.per.connection"])).toBeLessThanOrEqual(5);
    expect(config.retries).toBeUndefined();
    expect(config["transactional.id"]).toBeTruthy();
  });
});
