import type { Pattern } from "@/entities/pattern/model/pattern";

export const retryPattern: Pattern = {
  slug: "retry",
  name: "Retry",
  nameKo: "재시도",
  aliases: [
    "retry pattern",
    "다시 시도",
    "재전송",
    "maxAttempts",
    "retry_policy",
    "retryExceptions",
    "transient fault",
    "일시적 오류",
  ],
  kind: "pattern",
  category: "retry",
  summary: "일시적인 실패를 같은 요청을 다시 보내 넘깁니다",
  description:
    "원격 호출이 일시적인 이유로 실패하면 같은 요청을 다시 보냅니다. 다시 보내도 결과가 같은 요청만, 다시 시도해 볼 만한 실패에만 재시도합니다. 시도 횟수와 재시도까지 합친 전체 시간에 상한을 두고, 호출 경로의 한 층에서만 재시도합니다.",
  tags: ["Resilience4j", "Spring Boot", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/retry/guide").then((m) => m.guide),
  loadPreview: () => import("@/entities/pattern/catalog/retry/RetryDemo").then((m) => m.RetryDemo),
  loadStory: () => import("@/entities/pattern/catalog/retry/RetryStory").then((m) => m.RetryStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/retry/RetryThumbnail").then((m) => m.RetryThumbnail),
  sources: [
    {
      fileName: "retry.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/retry/retry.ts?raw"),
    },
    {
      fileName: "retry.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/retry/retry.go?raw"),
    },
    {
      fileName: "application.yml",
      role: "Resilience4j",
      language: "config",
      load: () => import("@/snippets/retry/application.yml?raw"),
    },
  ],
};
