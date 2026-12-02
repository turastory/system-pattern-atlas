import type { Pattern } from "@/entities/pattern/model/pattern";

export const rateLimitingPattern: Pattern = {
  slug: "rate-limiting",
  name: "Rate Limiting",
  nameKo: "레이트 리밋",
  aliases: [
    "처리율 제한",
    "요청 제한",
    "throttling",
    "rate limiter",
    "token bucket",
    "토큰 버킷",
    "leaky bucket",
    "fixed window",
    "sliding window",
    "429",
    "Too Many Requests",
    "local_ratelimit",
    "limit_req",
  ],
  kind: "pattern",
  category: "flow-control",
  summary: "정해진 시간 동안 받을 수 있는 요청 수에 상한을 둡니다",
  description:
    "클라이언트마다 일정 시간에 보낼 수 있는 요청 수를 정하고, 넘는 요청은 429 Too Many Requests로 거절하거나 늦춥니다. 세는 방법으로 토큰 버킷, 리키 버킷, 고정 윈도, 슬라이딩 윈도가 있고, 몰림을 얼마나 허용하는지가 서로 다릅니다. 한도는 프로세스 안에서 셀 수도 있고, 여러 인스턴스가 공유하는 저장소에서 셀 수도 있습니다.",
  tags: ["Envoy", "Nginx", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/rate-limiting/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/rate-limiting/RateLimitingDemo").then(
      (m) => m.RateLimitingDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/rate-limiting/RateLimitingStory").then(
      (m) => m.RateLimitingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/rate-limiting/RateLimitingThumbnail").then(
      (m) => m.RateLimitingThumbnail,
    ),
  sources: [
    {
      fileName: "rateLimit.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/rate-limiting/rateLimit.ts?raw"),
    },
    {
      fileName: "ratelimit.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/rate-limiting/ratelimit.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy local_ratelimit",
      language: "config",
      load: () => import("@/snippets/rate-limiting/envoy.yaml?raw"),
    },
  ],
};
