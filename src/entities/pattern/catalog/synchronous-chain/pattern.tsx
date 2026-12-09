import type { Pattern } from "@/entities/pattern/model/pattern";

export const synchronousChainPattern: Pattern = {
  slug: "synchronous-chain",
  name: "Synchronous Call Chain",
  nameKo: "동기 호출 사슬",
  aliases: [
    "deep call chain",
    "synchronous call chain",
    "chained synchronous calls",
    "HTTP request chain",
    "깊은 호출 사슬",
    "동기 호출 체인",
    "요청 사슬",
  ],
  kind: "antipattern",
  category: "distributed-anti",
  summary: "요청 하나가 여러 서비스를 동기로 줄줄이 거쳐 가용성이 곱으로 떨어집니다",
  description:
    "요청 하나에 답하려고 서비스가 다음 서비스를 동기로 부르고 기다리고, 그 서비스가 또 다음 서비스를 부르는 안티패턴입니다. 모든 단계가 성공해야 하므로 요청의 가용성은 단계 가용성의 곱에 가깝고, 단계마다의 지연과 드문 느린 호출이 모두 더해집니다. Microsoft의 .NET 마이크로서비스 가이드는 이런 요청의 사슬을 안티패턴이라 부르고, 비동기 메시징이나 통합 이벤트를 쓰라고 권합니다. go test 안에서 시드를 고정한 시뮬레이션으로, 가용성 99.9%인 서비스 1, 2, 4, 8개에 요청 100,000개를 사슬, 병렬 팬아웃, 비동기 메시징으로 보내 비교합니다.",
  tags: ["Go", "TypeScript", "Prometheus", "HTTP", "Microservices"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/synchronous-chain/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/synchronous-chain/SynchronousChainStory").then(
      (m) => m.SynchronousChainStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/synchronous-chain/SynchronousChainThumbnail").then(
      (m) => m.SynchronousChainThumbnail,
    ),
  sources: [
    {
      fileName: "chain.ts",
      role: "TypeScript (requests through k services as a chain, a parallel fan-out or asynchronous messaging; the story replays the recorded runs with it)",
      language: "typescript",
      load: () => import("@/snippets/synchronous-chain/chain.ts?raw"),
    },
    {
      fileName: "chain.go",
      role: "Go (the same model; the recorded runs used it inside go test)",
      language: "go",
      load: () => import("@/snippets/synchronous-chain/chain.go?raw"),
    },
    {
      fileName: "prometheus-rules.yml",
      role: "Prometheus rules: the chain's reachable success ratio as the product of its services' ratios, with an alert; checked and tested by promtool 3.5.0 in the recorded run",
      language: "config",
      load: () => import("@/snippets/synchronous-chain/prometheus-rules.yml?raw"),
    },
  ],
};
