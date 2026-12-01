import { describe, expect, it } from "vitest";

import connector from "@/snippets/dual-write/elasticsearch-sink.json";
import { unknownKeys } from "@/snippets/dual-write/elasticsearchSinkKeys";

const config: Record<string, string> = connector.config;

describe("elasticsearch-sink.json", () => {
  it("uses only documented property names", () => {
    expect(unknownKeys(config)).toEqual([]);
  });

  it("catches a misspelled key, which Kafka Connect itself would ignore", () => {
    expect(unknownKeys({ ...config, "behaviour.on.null.values": "delete" })).toEqual([
      "behaviour.on.null.values",
    ]);
    expect(unknownKeys({ ...config, "transforms.key.fields": "id" })).toEqual([
      "transforms.key.fields",
    ]);
  });

  it("versions every write by offset, so a stale write is rejected", () => {
    // key.ignore=false: the record key is the document id and the Kafka offset the external
    // version, for inserts and deletes. Upserts carry no version, so write.method stays insert.
    expect(config["key.ignore"]).toBe("false");
    expect(config["write.method"]).toBe("insert");
    expect(config["external.version.header"]).toBeUndefined();
  });

  it("turns a row delete into a document delete", () => {
    // The default for null values is FAIL, which would stop the task on the first tombstone.
    expect(config["behavior.on.null.values"]).toBe("delete");
    expect(config["transforms.unwrap.delete.tombstone.handling.mode"]).toBe("delete-to-tombstone");
  });

  it("indexes by the row id taken out of Debezium's key struct", () => {
    expect(config.transforms).toBe("unwrap,key");
    expect(config["transforms.key.type"]).toBe(
      "org.apache.kafka.connect.transforms.ExtractField$Key",
    );
    expect(config["transforms.key.field"]).toBe("id");
  });
});
