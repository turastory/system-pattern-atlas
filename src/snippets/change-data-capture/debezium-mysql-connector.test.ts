import { describe, expect, it } from "vitest";

import { CONFIG_NAMES, TOPIC } from "@/entities/pattern/catalog/change-data-capture/simulation";
import connector from "@/snippets/change-data-capture/debezium-mysql-connector.json";
import { unknownKeys } from "@/snippets/change-data-capture/debeziumMysqlKeys";

const config: Record<string, string> = connector.config;

describe("debezium-mysql-connector.json", () => {
  it("uses only documented property names", () => {
    expect(unknownKeys(config)).toEqual([]);
  });

  it("catches a misspelled key, which Kafka Connect itself would ignore", () => {
    expect(unknownKeys({ ...config, "tombstone.on.delete": "true" })).toEqual([
      "tombstone.on.delete",
    ]);
    expect(unknownKeys({ ...config, "value.converter.schema.enable": "false" })).toEqual([
      "value.converter.schema.enable",
    ]);
  });

  it("writes products changes to topicPrefix.databaseName.tableName", () => {
    const [database, table] = (config["table.include.list"] ?? "").split(".");
    expect(`${config["topic.prefix"]}.${database}.${table}`).toBe(TOPIC);
    expect(config["database.include.list"]).toBe(database);
  });

  it("sets the connector options the simulation shows", () => {
    expect(config[CONFIG_NAMES.snapshotMode]).toBe("initial");
    expect(config[CONFIG_NAMES.tombstonesOnDelete]).toBe("true");
    // offset.flush.interval.ms belongs to the Kafka Connect worker, not to the connector.
    expect(config[CONFIG_NAMES.offsetFlushIntervalMs]).toBeUndefined();
  });

  it("keeps the schema history in its own topic", () => {
    expect(config["schema.history.internal.kafka.topic"]).toBeTruthy();
    expect(config["schema.history.internal.kafka.topic"]).not.toBe(TOPIC);
    expect(config["database.server.id"]).toMatch(/^\d+$/);
  });
});
