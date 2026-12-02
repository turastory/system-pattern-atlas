import type { Pattern } from "@/entities/pattern/model/pattern";

export const poisonMessagePattern: Pattern = {
  slug: "poison-message",
  name: "Poison Message",
  nameKo: "독 메시지",
  aliases: [
    "poison pill",
    "poison queue",
    "poison record",
    "head-of-line blocking",
    "errors.tolerance",
    "delivery-limit",
    "독약 메시지",
  ],
  kind: "failure",
  category: "data-state",
  summary: "처리할 때마다 실패하는 메시지가 재시도되며 큐 소비를 막습니다",
  description:
    "몇 번을 받아도 처리에 실패하는 메시지 하나가 컨슈머를 멈추거나 같은 실패를 되풀이하게 합니다. 순서를 지키는 파티션이나 메시지 그룹에서는 그 뒤 메시지가 모두 기다립니다. 깨진 본문, 바뀐 직렬화 형식, 코드가 모르는 값이 흔한 원인이며, 브로커나 컨슈머가 시도 횟수를 세어 메시지를 옮기거나 건너뛰기 전까지 이어집니다.",
  tags: ["Kafka Connect", "Kafka", "Amazon SQS", "RabbitMQ", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/poison-message/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/poison-message/PoisonMessageDemo").then(
      (m) => m.PoisonMessageDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/poison-message/PoisonMessageStory").then(
      (m) => m.PoisonMessageStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/poison-message/PoisonMessageThumbnail").then(
      (m) => m.PoisonMessageThumbnail,
    ),
  sources: [
    {
      fileName: "sinkErrors.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/poison-message/sinkErrors.ts?raw"),
    },
    {
      fileName: "sinkerrors.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/poison-message/sinkerrors.go?raw"),
    },
    {
      fileName: "orders-sink.properties",
      role: "Kafka Connect sink connector",
      language: "config",
      load: () => import("@/snippets/poison-message/orders-sink.properties?raw"),
    },
  ],
};
