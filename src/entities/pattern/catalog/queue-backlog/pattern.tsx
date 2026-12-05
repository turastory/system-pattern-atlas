import type { Pattern } from "@/entities/pattern/model/pattern";

export const queueBacklogPattern: Pattern = {
  slug: "queue-backlog",
  name: "Queue Backlog",
  nameKo: "큐 적체",
  aliases: [
    "insurmountable backlog",
    "queue buildup",
    "message backlog",
    "적체",
    "x-message-ttl",
    "adaptive LIFO",
  ],
  kind: "failure",
  category: "overload",
  summary:
    "들어오는 속도가 처리 속도를 넘어 큐가 쌓이고, 원인이 사라진 뒤에도 오래 회복하지 못합니다",
  description:
    "도착률이 처리율을 잠깐이라도 넘으면 그동안 쌓인 메시지가 적체로 남습니다. 리틀의 법칙에 따라 큐가 길어진 만큼 대기 시간도 늘고, 적체는 처리율에서 도착률을 뺀 남는 여력으로만 줄어듭니다. 짧은 몰림이 긴 회복으로 이어지고, 그동안 처리한 오래된 메시지는 호출자가 이미 포기한 일일 수 있습니다.",
  tags: ["RabbitMQ", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/queue-backlog/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/queue-backlog/QueueBacklogStory").then(
      (m) => m.QueueBacklogStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/queue-backlog/QueueBacklogThumbnail").then(
      (m) => m.QueueBacklogThumbnail,
    ),
  sources: [
    {
      fileName: "backlog.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/queue-backlog/backlog.ts?raw"),
    },
    {
      fileName: "backlog.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/queue-backlog/backlog.go?raw"),
    },
    {
      fileName: "rabbitmq-definitions.json",
      role: "RabbitMQ definitions",
      language: "config",
      load: () => import("@/snippets/queue-backlog/rabbitmq-definitions.json?raw"),
    },
  ],
};
