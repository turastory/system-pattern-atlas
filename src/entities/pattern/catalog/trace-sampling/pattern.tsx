import type { Pattern } from "@/entities/pattern/model/pattern";

export const traceSamplingPattern: Pattern = {
  slug: "trace-sampling",
  name: "Trace Sampling",
  nameKo: "트레이스 샘플링",
  aliases: [
    "head sampling",
    "tail sampling",
    "ParentBased",
    "TraceIDRatioBased",
    "tail_sampling",
    "decision_wait",
    "adaptive sampling",
    "헤드 샘플링",
    "테일 샘플링",
    "적응형 샘플링",
  ],
  kind: "concept",
  category: "signals",
  summary: "트레이스 일부만 남겨 비용을 줄이고, 남길지를 시작이나 끝에서 정합니다",
  description:
    "모든 트레이스를 기록하고 저장하면 비용이 트래픽만큼 커져서, 트레이싱은 보통 일부 트레이스만 남깁니다. 헤드 샘플링은 루트 스팬이 시작될 때 trace ID로 비율을 정해 싸지만 드문 오류나 느린 요청을 놓칩니다. 하류 서비스는 부모의 결정을 따라야 부분 트레이스가 생기지 않습니다. 테일 샘플링은 Collector가 트레이스의 스팬을 모은 뒤 오류나 지연 정책으로 고르므로 드문 트레이스를 남기지만, 스팬을 메모리에 들고 있어야 하고 한 트레이스의 스팬이 한 인스턴스로 모여야 합니다.",
  tags: ["OpenTelemetry", "Collector", "Jaeger", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/trace-sampling/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/trace-sampling/TraceSamplingStory").then(
      (m) => m.TraceSamplingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/trace-sampling/TraceSamplingThumbnail").then(
      (m) => m.TraceSamplingThumbnail,
    ),
  sources: [
    {
      fileName: "sampling.ts",
      role: "TypeScript (TraceIDRatioBased, ParentBased and the tail policies; the page's model uses it)",
      language: "typescript",
      load: () => import("@/snippets/trace-sampling/sampling.ts?raw"),
    },
    {
      fileName: "sampler.go",
      role: "Go (the Go SDK's head sampling decision per hop, to check that services agree; standard library only)",
      language: "go",
      load: () => import("@/snippets/trace-sampling/sampler.go?raw"),
    },
    {
      fileName: "tail-sampling.yaml",
      role: "OpenTelemetry Collector tail_sampling policies; otelcol-contrib validate passed on 0.166.0 and the recorded runs used them",
      language: "config",
      load: () => import("@/snippets/trace-sampling/tail-sampling.yaml?raw"),
    },
  ],
};
