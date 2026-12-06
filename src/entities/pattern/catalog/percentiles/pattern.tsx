import type { Pattern } from "@/entities/pattern/model/pattern";

export const percentilesPattern: Pattern = {
  slug: "percentiles",
  name: "Percentiles vs Averages",
  nameKo: "백분위수와 평균",
  aliases: [
    "p99",
    "p50",
    "p99.9",
    "tail latency",
    "percentile",
    "median",
    "histogram_quantile",
    "백분위",
    "퍼센타일",
    "중앙값",
  ],
  kind: "concept",
  category: "reading-metrics",
  summary: "평균은 느린 소수를 가리므로 지연은 백분위수로 봅니다",
  description:
    "요청 대부분이 빠르고 일부만 훨씬 느리면 평균 지연은 전형적인 요청도 느린 요청도 보여 주지 않습니다. 지연을 작은 순서로 늘어놓고 50%, 99%, 99.9% 지점의 값을 읽는 백분위수는 전형적인 경우와 그럴듯한 최악의 경우를 함께 보여 줍니다. 백분위수는 평균 낼 수 없으므로 여러 인스턴스의 값은 히스토그램의 버킷 수를 먼저 더한 뒤 구하고, 높은 백분위일수록 표본이 많이 필요합니다. 요청 하나가 백엔드 여러 대를 기다리면 백엔드의 p99가 사용자의 중앙값이 되기 쉽습니다.",
  tags: ["Prometheus", "histogram_quantile", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/percentiles/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/percentiles/PercentilesStory").then(
      (m) => m.PercentilesStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/percentiles/PercentilesThumbnail").then(
      (m) => m.PercentilesThumbnail,
    ),
  sources: [
    {
      fileName: "percentiles.ts",
      role: "TypeScript (nearest-rank percentiles, merging bucket counts and a histogram_quantile estimate; the page's model uses it)",
      language: "typescript",
      load: () => import("@/snippets/percentiles/percentiles.ts?raw"),
    },
    {
      fileName: "histogram.go",
      role: "Go (an HTTP middleware that records durations in a mergeable bucketed histogram)",
      language: "go",
      load: () => import("@/snippets/percentiles/histogram.go?raw"),
    },
    {
      fileName: "prometheus-rules.yml",
      role: "Prometheus recording rules for per-instance and service p99; promtool check and test passed on prom/prometheus v3.8.0",
      language: "config",
      load: () => import("@/snippets/percentiles/prometheus-rules.yml?raw"),
    },
  ],
};
