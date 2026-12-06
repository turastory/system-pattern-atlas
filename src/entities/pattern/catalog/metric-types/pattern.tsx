import type { Pattern } from "@/entities/pattern/model/pattern";

export const metricTypesPattern: Pattern = {
  slug: "metric-types",
  name: "Metric Types",
  nameKo: "지표 유형",
  aliases: [
    "counter",
    "gauge",
    "histogram",
    "summary",
    "카운터",
    "게이지",
    "히스토그램",
    "요약",
    "native histogram",
  ],
  kind: "concept",
  category: "signals",
  summary:
    "지표를 누적만 하는 카운터, 오르내리는 게이지, 구간별로 세는 히스토그램과 요약으로 나눠 수집합니다",
  description:
    "지표를 값의 성질에 따라 나눈 유형입니다. 카운터는 늘어나기만 하는 누적 값이라 rate()로 초당 증가량을 읽고, 프로세스가 재시작해 0으로 돌아가도 보정됩니다. 게이지는 오르내리는 현재 값을 그대로 내보내고, 긁는 순간의 값만 남습니다. 지연처럼 분포를 봐야 하는 값은 인스턴스 안에서 분위수를 계산하는 요약이나, 버킷별로 세는 히스토그램으로 냅니다. 요약의 분위수는 인스턴스끼리 합칠 수 없어, 여러 인스턴스를 합친 분위수는 히스토그램의 버킷을 더해 구합니다. 그 정확도는 버킷 경계가 정합니다.",
  tags: ["Prometheus", "client_golang", "PromQL", "OpenTelemetry", "TypeScript", "Go", "rules.yml"],
  loadGuide: () => import("@/entities/pattern/catalog/metric-types/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/metric-types/MetricTypesStory").then(
      (m) => m.MetricTypesStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/metric-types/MetricTypesThumbnail").then(
      (m) => m.MetricTypesThumbnail,
    ),
  sources: [
    {
      fileName: "quantile.ts",
      role: "TypeScript (counter increase across resets and histogram_quantile on classic buckets; matches Prometheus 3.8.0 on the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/metric-types/quantile.ts?raw"),
    },
    {
      fileName: "middleware.go",
      role: "Go (an HTTP middleware that updates a counter, a gauge and a histogram; the recorded runs' app passed client_golang metrics to it)",
      language: "go",
      load: () => import("@/snippets/metric-types/middleware.go?raw"),
    },
    {
      fileName: "rules.yml",
      role: "Prometheus rules (rate over the counter, quantiles over summed buckets), checked with promtool check rules and promtool test rules",
      language: "config",
      load: () => import("@/snippets/metric-types/rules.yml?raw"),
    },
  ],
};
