import type { Pattern } from "@/entities/pattern/model/pattern";

export const retryAfterPattern: Pattern = {
  slug: "retry-after",
  name: "Retry-After",
  nameKo: "Retry-After 헤더",
  aliases: [
    "429",
    "503",
    "Retry-After header",
    "Too Many Requests",
    "Service Unavailable",
    "delay-seconds",
    "x-amz-retry-after",
    "rate_limited_retry_back_off",
    "재시도 시각",
  ],
  kind: "concept",
  category: "retry",
  summary: "서버가 다시 시도해도 되는 시점을 알려 주는 HTTP 헤더",
  description:
    "서버가 429나 503으로 거절하면서 다음 요청까지 기다릴 시간을 알립니다. 값은 초 단위 정수(delay-seconds)나 HTTP 날짜입니다. 클라이언트는 그 시간 동안 재시도를 미루고, 헤더가 없거나 너무 길면 지수 백오프로 돌아갑니다. 함께 거절된 클라이언트가 같은 값을 받으면 함께 돌아오므로 서버나 클라이언트가 값을 흩어야 합니다.",
  tags: ["HTTP", "Envoy", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/retry-after/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/retry-after/RetryAfterStory").then((m) => m.RetryAfterStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/retry-after/RetryAfterThumbnail").then(
      (m) => m.RetryAfterThumbnail,
    ),
  sources: [
    {
      fileName: "retryAfter.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/retry-after/retryAfter.ts?raw"),
    },
    {
      fileName: "retryafter.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/retry-after/retryafter.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy retry_policy",
      language: "config",
      load: () => import("@/snippets/retry-after/envoy.yaml?raw"),
    },
  ],
};
