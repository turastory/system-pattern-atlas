import type { Pattern } from "@/entities/pattern/model/pattern";

export const distributedTracingPattern: Pattern = {
  slug: "distributed-tracing",
  name: "Distributed Tracing",
  nameKo: "분산 트레이싱",
  aliases: [
    "trace",
    "span",
    "context propagation",
    "traceparent",
    "W3C Trace Context",
    "OpenTelemetry",
    "Jaeger",
    "Dapper",
    "span link",
    "트레이스",
    "스팬",
    "컨텍스트 전파",
  ],
  kind: "concept",
  category: "signals",
  summary: "요청 하나가 여러 서비스를 지나간 경로와 시간을 이어 봅니다",
  description:
    "요청 하나가 여러 서비스를 지나가면 서비스별 지표는 어느 서비스가 느린지는 보여 주지만 그 요청의 시간이 어디에 쓰였는지는 보여 주지 않습니다. 분산 트레이싱은 요청마다 작업 단위인 스팬을 기록하고, trace ID와 부모 span ID로 스팬을 트리로 묶어 경로와 시간을 보여 줍니다. 서비스 사이에서는 W3C traceparent 같은 헤더로 컨텍스트를 넘기며, 한 홉이라도 빠뜨리면 트레이스가 끊깁니다. 큐를 건너는 작업은 스팬 링크로 잇고, 기록 비용 때문에 보통 샘플링과 함께 운영합니다.",
  tags: ["OpenTelemetry", "W3C Trace Context", "Jaeger", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/distributed-tracing/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/distributed-tracing/DistributedTracingStory").then(
      (m) => m.DistributedTracingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/distributed-tracing/DistributedTracingThumbnail").then(
      (m) => m.DistributedTracingThumbnail,
    ),
  sources: [
    {
      fileName: "trace.ts",
      role: "TypeScript (assembling exported spans into traces, orphans, self time and links; the page's model uses it)",
      language: "typescript",
      load: () => import("@/snippets/distributed-tracing/trace.ts?raw"),
    },
    {
      fileName: "traceparent.go",
      role: "Go (what a W3C Trace Context propagator does per hop: parse, child span, inject; standard library only)",
      language: "go",
      load: () => import("@/snippets/distributed-tracing/traceparent.go?raw"),
    },
    {
      fileName: "otel-collector.yaml",
      role: "OpenTelemetry Collector between services and Jaeger; otelcol-contrib validate passed on 0.166.0",
      language: "config",
      load: () => import("@/snippets/distributed-tracing/otel-collector.yaml?raw"),
    },
  ],
};
