import type { Pattern } from "@/entities/pattern/model/pattern";

export const duplicateProcessingPattern: Pattern = {
  slug: "duplicate-processing",
  name: "Duplicate Processing",
  nameKo: "중복 처리",
  aliases: [
    "double charge",
    "double processing",
    "duplicate delivery",
    "redelivery",
    "중복 결제",
    "중복 발송",
    "max.poll.interval.ms",
    "CommitFailedException",
  ],
  kind: "failure",
  category: "data-state",
  summary: "재시도나 재전송 때문에 같은 작업이 두 번 반영됩니다",
  description:
    "같은 메시지나 요청이 두 번 처리되어 결제, 메일, 카운터 같은 효과가 두 번 남습니다. 최소 한 번 전달하는 브로커는 컨슈머가 처리한 뒤 위치를 커밋하기 전에 그룹에서 빠지거나 죽으면 그 메시지를 다시 줍니다. 응답을 못 받은 클라이언트의 재시도, 웹훅 재전송, 아웃박스 릴레이의 재발행도 같은 효과를 냅니다.",
  tags: ["Kafka", "Amazon SQS", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/duplicate-processing/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/duplicate-processing/DuplicateProcessingDemo").then(
      (m) => m.DuplicateProcessingDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/duplicate-processing/DuplicateProcessingStory").then(
      (m) => m.DuplicateProcessingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/duplicate-processing/DuplicateProcessingThumbnail").then(
      (m) => m.DuplicateProcessingThumbnail,
    ),
  sources: [
    {
      fileName: "billing.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/duplicate-processing/billing.ts?raw"),
    },
    {
      fileName: "billing.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/duplicate-processing/billing.go?raw"),
    },
    {
      fileName: "billing-consumer.properties",
      role: "Kafka consumer",
      language: "config",
      load: () => import("@/snippets/duplicate-processing/billing-consumer.properties?raw"),
    },
  ],
};
