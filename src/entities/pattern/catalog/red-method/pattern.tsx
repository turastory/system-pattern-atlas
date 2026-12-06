import type { Pattern } from "@/entities/pattern/model/pattern";

export const redMethodPattern: Pattern = {
  slug: "red-method",
  name: "RED Method",
  nameKo: "RED 방법",
  aliases: [
    "rate errors duration",
    "RED",
    "request rate",
    "error ratio",
    "요청 수",
    "오류 비율",
    "소요 시간",
    "Tom Wilkie",
  ],
  kind: "concept",
  category: "reading-metrics",
  summary: "요청 기반 서비스를 요청 수, 오류, 소요 시간으로 봅니다",
  description:
    "요청을 받는 서비스마다 세 가지를 보는 방법입니다. Rate는 초당 요청 수, Errors는 그 가운데 실패한 요청, Duration은 요청이 걸린 시간의 분포입니다. Tom Wilkie가 2015년에 마이크로서비스를 위한 모니터링 방법으로 만들었습니다. 세 값 모두 사용자가 겪는 일을 직접 세므로 증상을 알리는 알림과 SLA에 맞습니다. 라우트별로 나눠 보면 실패하거나 느려진 곳이 바로 드러납니다. 자원이 얼마나 찼는지는 보지 않으므로, 큐가 쌓이거나 풀이 가득 차는 일은 USE 방법이나 포화도 지표로 따로 봅니다.",
  tags: [
    "Prometheus",
    "client_golang",
    "PromQL",
    "OpenTelemetry",
    "TypeScript",
    "Go",
    "red-rules.yml",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/red-method/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/red-method/RedMethodStory").then((m) => m.RedMethodStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/red-method/RedMethodThumbnail").then(
      (m) => m.RedMethodThumbnail,
    ),
  sources: [
    {
      fileName: "red.ts",
      role: "TypeScript (rate, 5xx ratio and histogram_quantile per route from two readings of the counters; matches Prometheus 3.8.0 on the recorded run)",
      language: "typescript",
      load: () => import("@/snippets/red-method/red.ts?raw"),
    },
    {
      fileName: "red.go",
      role: "Go (an HTTP middleware that records route, status and duration; the recorded run's service passed client_golang metrics to it)",
      language: "go",
      load: () => import("@/snippets/red-method/red.go?raw"),
    },
    {
      fileName: "red-rules.yml",
      role: "Prometheus rules (rate, error ratio and p50/p99 per route, two symptom alerts), checked with promtool check rules and promtool test rules",
      language: "config",
      load: () => import("@/snippets/red-method/red-rules.yml?raw"),
    },
  ],
};
