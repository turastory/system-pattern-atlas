import type { Pattern } from "@/entities/pattern/model/pattern";

export const queueBasedLoadLevelingPattern: Pattern = {
  slug: "queue-based-load-leveling",
  name: "Queue-Based Load Leveling",
  nameKo: "큐 기반 부하 평준화",
  aliases: [
    "load leveling",
    "버퍼 큐",
    "부하 평준화",
    "work queue",
    "x-max-length",
    "reject-publish",
    "backlog per instance",
    "MaximumConcurrency",
  ],
  kind: "pattern",
  category: "flow-control",
  summary: "요청을 큐에 쌓고 처리하는 쪽은 자기 속도로 꺼내 순간 부하를 평탄하게 만듭니다",
  description:
    "태스크와 서비스 사이에 큐를 두어, 몰려오는 요청은 큐에 쌓고 서비스는 감당할 수 있는 속도로 꺼냅니다. 서비스는 최대 부하가 아니라 평균 부하에 맞춰 두면 됩니다. 몰림이 끝나지 않으면 큐가 커지기만 하므로 큐 길이 상한, 생산자 쪽 거절, 소비자 확장의 상한을 함께 둡니다.",
  tags: ["RabbitMQ", "Amazon SQS", "Azure Service Bus", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/queue-based-load-leveling/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/queue-based-load-leveling/QueueBasedLoadLevelingStory").then(
      (m) => m.QueueBasedLoadLevelingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/queue-based-load-leveling/QueueBasedLoadLevelingThumbnail").then(
      (m) => m.QueueBasedLoadLevelingThumbnail,
    ),
  sources: [
    {
      fileName: "loadLeveling.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/queue-based-load-leveling/loadLeveling.ts?raw"),
    },
    {
      fileName: "loadleveling.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/queue-based-load-leveling/loadleveling.go?raw"),
    },
    {
      fileName: "rabbitmq-definitions.json",
      role: "RabbitMQ queue with x-max-length",
      language: "config",
      load: () => import("@/snippets/queue-based-load-leveling/rabbitmq-definitions.json?raw"),
    },
  ],
};
