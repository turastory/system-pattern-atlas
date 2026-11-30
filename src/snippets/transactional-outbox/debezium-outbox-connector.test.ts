import { describe, expect, it } from "vitest";

import connector from "@/snippets/transactional-outbox/debezium-outbox-connector.json";
import { unknownKeys } from "@/snippets/transactional-outbox/debeziumOutboxKeys";
import { topicFor } from "@/snippets/transactional-outbox/outbox";

const config: Record<string, string> = connector.config;

describe("debezium-outbox-connector.json", () => {
  it("uses only documented property names", () => {
    expect(unknownKeys(config)).toEqual([]);
  });

  it("catches a misspelled key, which Kafka Connect itself would ignore", () => {
    expect(unknownKeys({ ...config, "transforms.outbox.route.topic.replacment": "x" })).toEqual([
      "transforms.outbox.route.topic.replacment",
    ]);
    expect(unknownKeys({ ...config, "table.include": "public.outbox" })).toEqual(["table.include"]);
  });

  it("captures only the outbox table through the Outbox Event Router", () => {
    expect(config["connector.class"]).toBe("io.debezium.connector.postgresql.PostgresConnector");
    expect(config["table.include.list"]).toBe("public.outbox");
    expect(config.transforms).toBe("outbox");
    expect(config["transforms.outbox.type"]).toBe("io.debezium.transforms.outbox.EventRouter");
    expect(config["value.converter"]).toBe("org.apache.kafka.connect.json.JsonConverter");
  });

  it("routes to the same topic and key as the polling relay in outbox.ts", () => {
    const message = {
      id: "m-1",
      aggregateType: "order",
      aggregateId: "o-1",
      type: "OrderCreated",
      payload: "{}",
    };
    const replacement = config["transforms.outbox.route.topic.replacement"] ?? "";
    expect(replacement.replace("${routedByValue}", message.aggregateType)).toBe(topicFor(message));
    expect(config["transforms.outbox.route.by.field"]).toBe("aggregatetype");
    expect(config["transforms.outbox.table.field.event.key"]).toBe("aggregateid");
  });
});
