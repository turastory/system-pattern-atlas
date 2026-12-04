import type { Pattern } from "@/entities/pattern/model/pattern";

export const partitionOrderingPattern: Pattern = {
  slug: "partition-ordering",
  name: "Per-Partition Ordering",
  nameKo: "파티션 단위 순서 보장",
  aliases: [
    "message key",
    "메시지 키",
    "ordering key",
    "partition key",
    "파티션 키",
    "key ordering",
    "키 순서",
    "murmur2",
    "sticky partitioner",
    "enable.idempotence",
    "max.in.flight.requests.per.connection",
    "message group id",
    "hot partition",
    "핫 파티션",
  ],
  kind: "concept",
  category: "messaging",
  summary: "같은 키의 메시지는 같은 파티션에 넣어 그 안에서만 순서를 지킵니다",
  description:
    "Kafka 같은 로그 기반 브로커는 파티션 하나 안에서만 쓰인 순서대로 읽게 보장하고, 파티션 사이의 순서는 보장하지 않습니다. 순서가 필요한 이벤트에 같은 메시지 키를 주면 같은 파티션에 들어가 그 키의 순서가 지켜집니다. 키가 다른 이벤트끼리는 순서가 섞이고, 파티션 수를 바꾸면 키가 다른 파티션으로 옮겨 갑니다.",
  tags: ["Apache Kafka", "Debezium", "Amazon Kinesis", "Amazon SQS FIFO", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/partition-ordering/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/partition-ordering/PartitionOrderingStory").then(
      (m) => m.PartitionOrderingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/partition-ordering/PartitionOrderingThumbnail").then(
      (m) => m.PartitionOrderingThumbnail,
    ),
  sources: [
    {
      fileName: "partitioner.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/partition-ordering/partitioner.ts?raw"),
    },
    {
      fileName: "partitioner.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/partition-ordering/partitioner.go?raw"),
    },
    {
      fileName: "producer.properties",
      role: "Kafka producer (kafka-clients 4.1)",
      language: "config",
      load: () => import("@/snippets/partition-ordering/producer.properties?raw"),
    },
  ],
};
