import type { Pattern } from "@/entities/pattern/model/pattern";

export const threePillarsPattern: Pattern = {
  slug: "three-pillars",
  name: "Logs, Metrics, Traces",
  nameKo: "로그, 지표, 트레이스",
  aliases: [
    "three pillars",
    "three pillars of observability",
    "telemetry signals",
    "exemplar",
    "trace_id",
    "wide events",
    "세 기둥",
    "관측 신호",
  ],
  kind: "concept",
  category: "signals",
  summary: "관측에 쓰는 세 가지 기본 신호와 각자 답하는 질문",
  description:
    "시스템을 관측할 때 흔히 쓰는 세 신호입니다. 지표는 많은 측정을 시간 구간마다 합친 숫자라 싸게 늘 지켜볼 수 있고 이상이 생겼다는 것을 알립니다. 로그는 사건 하나하나의 기록이라 어떤 요청이 어떤 오류로 실패했는지 답합니다. 트레이스는 요청 하나가 서비스들을 지난 경로를 스팬의 트리로 남겨 시간이 어디에 들었는지 보여 줍니다. 세 신호에 같은 trace_id를 남기면 지표의 exemplar에서 트레이스와 로그로 옮겨 갈 수 있습니다. 세 기둥이라는 틀은 데이터 형식을 나눈 것일 뿐 관측 가능성 자체가 아니라는 비판도 있습니다.",
  tags: ["OpenTelemetry", "Prometheus", "exemplars", "W3C Trace Context", "Go", "TypeScript"],
  loadGuide: () => import("@/entities/pattern/catalog/three-pillars/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/three-pillars/ThreePillarsStory").then(
      (m) => m.ThreePillarsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/three-pillars/ThreePillarsThumbnail").then(
      (m) => m.ThreePillarsThumbnail,
    ),
  sources: [
    {
      fileName: "signals.ts",
      role: "TypeScript (where a trace's time went, logs and spans by trace_id, p99 per field from wide log lines; the recorded runs were summarized with it)",
      language: "typescript",
      load: () => import("@/snippets/three-pillars/signals.ts?raw"),
    },
    {
      fileName: "correlate.go",
      role: "Go (W3C traceparent, a log/slog handler that adds trace_id and span_id, exemplar labels; the recorded services used it)",
      language: "go",
      load: () => import("@/snippets/three-pillars/correlate.go?raw"),
    },
    {
      fileName: "prometheus.yml",
      role: "Prometheus 3.8 scrape config for exemplars; promtool check config passed and the recorded run used it with --enable-feature=exemplar-storage",
      language: "config",
      load: () => import("@/snippets/three-pillars/prometheus.yml?raw"),
    },
  ],
};
