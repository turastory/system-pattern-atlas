import type { Pattern } from "@/entities/pattern/model/pattern";

export const idempotentConsumerPattern: Pattern = {
  slug: "idempotent-consumer",
  name: "Idempotent Consumer",
  nameKo: "멱등 컨슈머",
  aliases: [
    "멱등 소비자",
    "inbox pattern",
    "인박스 패턴",
    "message deduplication",
    "메시지 중복 제거",
    "Idempotent Receiver",
    "processed_messages",
    "at-least-once",
  ],
  kind: "pattern",
  category: "idempotency",
  summary: "처리한 메시지 id를 기록해 같은 메시지가 다시 와도 한 번만 반영합니다",
  description:
    "최소 한 번 전달에서는 컨슈머가 반영한 뒤 ack 전에 죽으면 같은 메시지가 다시 옵니다. 컨슈머는 메시지 id를 처리 기록 테이블에 넣는 일과 메시지의 효과를 한 트랜잭션으로 커밋하고, 이미 기록된 id는 건너뜁니다. 효과가 그 자체로 멱등하면(업서트, 버전 조건 갱신) 기록 없이도 같은 결과를 얻습니다.",
  tags: ["PostgreSQL", "Kafka", "Amazon SQS", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/idempotent-consumer/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/idempotent-consumer/IdempotentConsumerDemo").then(
      (m) => m.IdempotentConsumerDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/idempotent-consumer/IdempotentConsumerStory").then(
      (m) => m.IdempotentConsumerStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/idempotent-consumer/IdempotentConsumerThumbnail").then(
      (m) => m.IdempotentConsumerThumbnail,
    ),
  sources: [
    {
      fileName: "idempotentConsumer.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/idempotent-consumer/idempotentConsumer.ts?raw"),
    },
    {
      fileName: "consumer.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/idempotent-consumer/consumer.go?raw"),
    },
    {
      fileName: "processed_messages.sql",
      role: "PostgreSQL",
      language: "config",
      load: () => import("@/snippets/idempotent-consumer/processed_messages.sql?raw"),
    },
  ],
};
