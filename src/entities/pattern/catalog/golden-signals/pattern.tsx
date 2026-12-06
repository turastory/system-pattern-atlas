import type { Pattern } from "@/entities/pattern/model/pattern";

export const goldenSignalsPattern: Pattern = {
  slug: "golden-signals",
  name: "Four Golden Signals",
  nameKo: "네 가지 황금 신호",
  aliases: [
    "golden signals",
    "latency traffic errors saturation",
    "골든 시그널",
    "황금 신호",
    "지연",
    "트래픽",
    "오류",
    "포화도",
    "Google SRE",
  ],
  kind: "concept",
  category: "reading-metrics",
  summary: "사용자 대면 서비스를 지연, 트래픽, 오류, 포화도 네 지표로 봅니다",
  description:
    "Google SRE 책이 사용자 대면 시스템에서 지표를 넷만 잴 수 있다면 재라고 꼽은 네 신호입니다. 지연은 요청 하나를 처리하는 데 걸린 시간이고, 성공한 요청과 실패한 요청을 나눠 봅니다. 트래픽은 시스템에 걸리는 수요로, 웹 서비스라면 초당 HTTP 요청 수입니다. 오류는 실패한 요청의 비율이고, 포화도는 가장 먼저 바닥나는 자원이 얼마나 찼는지입니다. 네 신호 가운데 하나라도 문제가 되면 사람을 부르라고 하며, 포화도는 문제에 가까워졌을 때 부릅니다. 지연과 오류는 사용자가 겪는 증상이고, 트래픽과 포화도는 한계에 얼마나 가까운지를 알려 줍니다.",
  tags: [
    "Google SRE",
    "Prometheus",
    "client_golang",
    "PromQL",
    "nginx",
    "TypeScript",
    "Go",
    "golden-rules.yml",
  ],
  loadGuide: () => import("@/entities/pattern/catalog/golden-signals/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/golden-signals/GoldenSignalsStory").then(
      (m) => m.GoldenSignalsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/golden-signals/GoldenSignalsThumbnail").then(
      (m) => m.GoldenSignalsThumbnail,
    ),
  sources: [
    {
      fileName: "goldenSignals.ts",
      role: "TypeScript (the four signals from two readings of the counters, latency split by outcome, and the alert thresholds of golden-rules.yml)",
      language: "typescript",
      load: () => import("@/snippets/golden-signals/goldenSignals.ts?raw"),
    },
    {
      fileName: "signals.go",
      role: "Go (an HTTP middleware that records status and outcome, and the worker pool whose busy time is the saturation signal; the recorded run's service used both)",
      language: "go",
      load: () => import("@/snippets/golden-signals/signals.go?raw"),
    },
    {
      fileName: "golden-rules.yml",
      role: "Prometheus rules (the four signals as recording rules, pages on latency and errors, tickets on traffic and saturation), checked with promtool check rules and promtool test rules",
      language: "config",
      load: () => import("@/snippets/golden-signals/golden-rules.yml?raw"),
    },
  ],
};
