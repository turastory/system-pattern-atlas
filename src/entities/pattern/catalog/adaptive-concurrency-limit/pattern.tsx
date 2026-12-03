import type { Pattern } from "@/entities/pattern/model/pattern";

export const adaptiveConcurrencyLimitPattern: Pattern = {
  slug: "adaptive-concurrency-limit",
  name: "Adaptive Concurrency Limit",
  nameKo: "적응형 동시성 제한",
  aliases: [
    "concurrency limits",
    "동시성 한도",
    "AIMD",
    "Vegas",
    "Gradient",
    "Gradient2",
    "concurrency-limits",
    "adaptive request concurrency",
    "ARC",
  ],
  kind: "pattern",
  category: "flow-control",
  summary: "지연 시간 변화를 보고 동시 처리 한도를 스스로 늘리고 줄입니다",
  description:
    "처리 중인 요청 수에 한도를 두고, 한도에 닿으면 새 요청을 바로 거절합니다. 한도는 정해 두지 않고 응답을 보며 고칩니다. 손실 기반 AIMD는 실패나 타임아웃이 나면 한도를 일정 비율로 줄이고, 지연 기반 방식은 큐가 없을 때의 지연(minRTT)과 지금 지연의 비율로 한도를 줄이거나 늘립니다. Netflix concurrency-limits, Envoy adaptive_concurrency, Vector의 Adaptive Request Concurrency가 이 방식입니다.",
  tags: ["Netflix concurrency-limits", "Vector", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/adaptive-concurrency-limit/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/adaptive-concurrency-limit/AdaptiveConcurrencyLimitStory").then(
      (m) => m.AdaptiveConcurrencyLimitStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/adaptive-concurrency-limit/AdaptiveConcurrencyLimitThumbnail").then(
      (m) => m.AdaptiveConcurrencyLimitThumbnail,
    ),
  sources: [
    {
      fileName: "concurrencyLimit.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/adaptive-concurrency-limit/concurrencyLimit.ts?raw"),
    },
    {
      fileName: "concurrency_limit.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/adaptive-concurrency-limit/concurrency_limit.go?raw"),
    },
    {
      fileName: "vector.yaml",
      role: "Vector (HTTP sink)",
      language: "config",
      load: () => import("@/snippets/adaptive-concurrency-limit/vector.yaml?raw"),
    },
  ],
};
