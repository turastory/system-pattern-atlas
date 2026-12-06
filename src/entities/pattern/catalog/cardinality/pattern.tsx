import type { Pattern } from "@/entities/pattern/model/pattern";

export const cardinalityPattern: Pattern = {
  slug: "cardinality",
  name: "Metric Cardinality",
  nameKo: "지표 카디널리티",
  aliases: [
    "high cardinality",
    "label explosion",
    "cardinality explosion",
    "카디널리티",
    "카디널리티 폭발",
    "sample_limit",
  ],
  kind: "concept",
  category: "reading-metrics",
  summary:
    "라벨 값 조합마다 시계열이 하나씩 생겨, 사용자 ID 같은 값을 라벨에 넣으면 시계열 수가 폭발합니다",
  description:
    "지표 하나가 가진 라벨 값 조합의 수입니다. Prometheus는 지표 이름과 라벨 값의 조합마다 시계열을 따로 저장하므로, 시계열 수는 라벨마다 가진 값 수의 곱까지 늘 수 있습니다. 사용자 ID나 ID가 든 경로처럼 끝없이 늘어나는 값을 라벨에 넣으면 수집 서버의 메모리, 스크레이프 시간, 쿼리 시간이 함께 늘고, 고전 히스토그램은 여기에 버킷 수를 다시 곱합니다. 라벨 값은 경로 템플릿처럼 묶고, 고유 값은 로그에 남기며, sample_limit 같은 스크레이프 한도로 사고를 막습니다.",
  tags: ["Prometheus", "client_golang", "OpenTelemetry", "TypeScript", "Go", "prometheus.yml"],
  loadGuide: () => import("@/entities/pattern/catalog/cardinality/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/cardinality/CardinalityStory").then(
      (m) => m.CardinalityStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/cardinality/CardinalityThumbnail").then(
      (m) => m.CardinalityThumbnail,
    ),
  sources: [
    {
      fileName: "seriesCount.ts",
      role: "TypeScript (series a metric creates from its label values and type, and the sample_limit check; matches what Prometheus 3.8.0 stored in the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/cardinality/seriesCount.ts?raw"),
    },
    {
      fileName: "route.go",
      role: "Go (labels a request with its route template instead of the raw path; the recorded template run used it)",
      language: "go",
      load: () => import("@/snippets/cardinality/route.go?raw"),
    },
    {
      fileName: "prometheus.yml",
      role: "Prometheus scrape config with sample_limit and label limits, checked with promtool check config; every recorded run scraped with it",
      language: "config",
      load: () => import("@/snippets/cardinality/prometheus.yml?raw"),
    },
  ],
};
