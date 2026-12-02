import type { Pattern } from "@/entities/pattern/model/pattern";

export const transactionalOutboxPattern: Pattern = {
  slug: "transactional-outbox",
  name: "Transactional Outbox",
  nameKo: "트랜잭셔널 아웃박스",
  aliases: [
    "아웃박스",
    "아웃박스 패턴",
    "outbox",
    "outbox pattern",
    "Outbox Event Router",
    "polling publisher",
    "transaction log tailing",
  ],
  kind: "pattern",
  category: "messaging",
  summary: "DB 변경과 보낼 메시지를 같은 트랜잭션으로 저장하고 메시지는 따로 발행합니다",
  description:
    "업무 데이터와 보낼 메시지를 같은 로컬 트랜잭션으로 저장하고(메시지는 아웃박스 테이블), 별도 릴레이가 커밋된 메시지를 브로커에 발행합니다. 커밋되면 메시지가 나가고 롤백되면 나가지 않으며, DB와 브로커를 2PC로 묶지 않습니다. 릴레이가 발행 후 기록 전에 죽으면 다시 보내므로 전달은 최소 한 번이고, 컨슈머는 중복을 걸러야 합니다.",
  tags: ["Debezium", "PostgreSQL", "Kafka", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/transactional-outbox/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/transactional-outbox/TransactionalOutboxDemo").then(
      (m) => m.TransactionalOutboxDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/transactional-outbox/TransactionalOutboxStory").then(
      (m) => m.TransactionalOutboxStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/transactional-outbox/TransactionalOutboxThumbnail").then(
      (m) => m.TransactionalOutboxThumbnail,
    ),
  sources: [
    {
      fileName: "outbox.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/transactional-outbox/outbox.ts?raw"),
    },
    {
      fileName: "outbox.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/transactional-outbox/outbox.go?raw"),
    },
    {
      fileName: "debezium-outbox-connector.json",
      role: "Debezium Outbox Event Router (Kafka Connect)",
      language: "config",
      load: () => import("@/snippets/transactional-outbox/debezium-outbox-connector.json?raw"),
    },
  ],
};
