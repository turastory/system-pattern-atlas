import type { Pattern } from "@/entities/pattern/model/pattern";

export const exponentialBackoffPattern: Pattern = {
  slug: "exponential-backoff",
  name: "Exponential Backoff",
  nameKo: "지수 백오프",
  aliases: [
    "backoff",
    "백오프",
    "exponential retry",
    "capped exponential backoff",
    "truncated exponential backoff",
    "initialBackoff",
    "maxBackoff",
    "backoffMultiplier",
    "retry_back_off",
  ],
  kind: "pattern",
  category: "retry",
  summary: "재시도 간격을 실패할 때마다 배수로 늘립니다",
  description:
    "재시도 사이의 대기 시간을 실패할 때마다 일정한 배수로 늘립니다. n번째 재시도는 처음 간격에 배수의 n-1제곱을 곱한 만큼 기다리고, 대기 시간은 정한 상한을 넘지 않습니다. 짧은 장애에는 빨리 다시 시도하고, 길어지는 장애에는 시도를 줄여 대상이 회복할 시간을 줍니다.",
  tags: ["gRPC", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/exponential-backoff/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/exponential-backoff/ExponentialBackoffDemo").then(
      (m) => m.ExponentialBackoffDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/exponential-backoff/ExponentialBackoffStory").then(
      (m) => m.ExponentialBackoffStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/exponential-backoff/ExponentialBackoffThumbnail").then(
      (m) => m.ExponentialBackoffThumbnail,
    ),
  sources: [
    {
      fileName: "backoff.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/exponential-backoff/backoff.ts?raw"),
    },
    {
      fileName: "backoff.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/exponential-backoff/backoff.go?raw"),
    },
    {
      fileName: "service-config.json",
      role: "gRPC service config",
      language: "config",
      load: () => import("@/snippets/exponential-backoff/service-config.json?raw"),
    },
  ],
};
