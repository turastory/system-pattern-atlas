import type { Pattern } from "@/entities/pattern/model/pattern";

export const deadLetterQueuePattern: Pattern = {
  slug: "dead-letter-queue",
  name: "Dead Letter Queue",
  nameKo: "데드 레터 큐",
  aliases: [
    "DLQ",
    "dead-letter",
    "dead letter topic",
    "DLT",
    "redrive policy",
    "maxReceiveCount",
    "dead-letter exchange",
    "DLX",
    "데드레터 큐",
  ],
  kind: "pattern",
  category: "messaging",
  summary: "여러 번 처리에 실패한 메시지를 따로 빼 두어 큐 전체가 막히지 않게 합니다",
  description:
    "같은 메시지가 정해진 횟수만큼 처리에 실패하면 별도 큐로 옮기고 다음 메시지로 넘어갑니다. SQS, Azure Service Bus, RabbitMQ는 브로커가 수신 횟수를 세어 옮기고, Kafka에서는 컨슈머나 Kafka Connect가 DLQ 토픽에 씁니다. 옮긴 메시지는 원인을 고친 뒤 다시 보내 처리하며, 그때 순서가 바뀝니다.",
  tags: ["Amazon SQS", "Kafka", "RabbitMQ", "CloudFormation", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/dead-letter-queue/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/dead-letter-queue/DeadLetterQueueDemo").then(
      (m) => m.DeadLetterQueueDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/dead-letter-queue/DeadLetterQueueStory").then(
      (m) => m.DeadLetterQueueStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/dead-letter-queue/DeadLetterQueueThumbnail").then(
      (m) => m.DeadLetterQueueThumbnail,
    ),
  sources: [
    {
      fileName: "deadLetterQueue.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/dead-letter-queue/deadLetterQueue.ts?raw"),
    },
    {
      fileName: "deadletter.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/dead-letter-queue/deadletter.go?raw"),
    },
    {
      fileName: "orders-queue.yaml",
      role: "SQS redrive policy (CloudFormation)",
      language: "config",
      load: () => import("@/snippets/dead-letter-queue/orders-queue.yaml?raw"),
    },
  ],
};
