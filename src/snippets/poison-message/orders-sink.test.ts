import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import source from "@/snippets/poison-message/orders-sink.properties?raw";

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

/**
 * SinkConnectorConfig.configDef() and FileStreamSinkConnector.config() names of Kafka Connect
 * 4.1.1, printed by research/verify/poison-message/run.sh (CheckSinkConfig.java). The same run
 * validates this file's values with configDef().validate() and runs it against a broker.
 */
const KEYS_FILE = resolve(
  process.cwd(),
  "../research/verify/poison-message/sink-connector-keys.txt",
);
const known = new Set(
  readFileSync(KEYS_FILE, "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split(" ")[1]),
);
const config = parseProperties(source);
const isConverterOption = (key: string) => /^(key|value|header)\.converter\..+/.test(key);

describe("orders-sink.properties", () => {
  it("uses only names Kafka Connect 4.1.1 defines for this sink connector", () => {
    const unknown = Object.keys(config).filter((key) => !known.has(key) && !isConverterOption(key));
    expect(unknown).toEqual([]);
    expect(known.has("errors.deadletterqueue.context.headers.enable")).toBe(true);
  });

  it("catches a misspelled errors key, which Connect would ignore", () => {
    expect(known.has("errors.log.enabled")).toBe(false);
  });

  it("skips poison records into a dead-letter topic instead of failing the task", () => {
    expect(config["errors.tolerance"]).toBe("all");
    expect(config["errors.deadletterqueue.topic.name"]).toBe("orders-dlq");
    expect(config["errors.deadletterqueue.context.headers.enable"]).toBe("true");
    expect(config["errors.log.enable"]).toBe("true");
    expect(config["errors.log.include.messages"]).toBe("false");
  });

  it("leaves the dead-letter topic's replication factor at its default of 3", () => {
    expect(config["errors.deadletterqueue.topic.replication.factor"]).toBeUndefined();
  });
});
