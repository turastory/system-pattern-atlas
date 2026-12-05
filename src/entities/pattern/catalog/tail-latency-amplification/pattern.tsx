import type { Pattern } from "@/entities/pattern/model/pattern";

export const tailLatencyAmplificationPattern: Pattern = {
  slug: "tail-latency-amplification",
  name: "Tail Latency Amplification",
  nameKo: "꼬리 지연 증폭",
  aliases: [
    "fan-out latency",
    "tail at scale",
    "The Tail at Scale",
    "팬아웃 지연",
    "꼬리 지연",
    "tail latency",
    "p99",
    "latency-induced probation",
    "good enough",
  ],
  kind: "failure",
  category: "partial",
  summary: "여러 서버에 나눠 보낸 요청은 가장 느린 한 곳 때문에 전체가 느려집니다",
  description:
    "요청 하나를 여러 서버에 팬아웃하고 응답을 모두 기다리면, 요청은 가장 느린 서버만큼 늦습니다. 서버마다 느릴 확률이 p로 독립이면 서버 n대에 팬아웃한 요청이 느린 서버를 만날 확률은 1-(1-p)^n입니다. 100번에 1번 1초 걸리는 서버 100대의 응답을 모두 모으면 사용자 요청의 63%가 1초를 넘깁니다. 서버 하나에서는 드문 꼬리 지연이 서비스 전체에서는 흔한 지연이 됩니다.",
  tags: ["Prometheus", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/tail-latency-amplification/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/tail-latency-amplification/TailLatencyAmplificationStory").then(
      (m) => m.TailLatencyAmplificationStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/tail-latency-amplification/TailLatencyAmplificationThumbnail").then(
      (m) => m.TailLatencyAmplificationThumbnail,
    ),
  sources: [
    {
      fileName: "fanout.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/tail-latency-amplification/fanout.ts?raw"),
    },
    {
      fileName: "fanout.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/tail-latency-amplification/fanout.go?raw"),
    },
    {
      fileName: "prometheus-rules.yml",
      role: "Prometheus rules",
      language: "config",
      load: () => import("@/snippets/tail-latency-amplification/prometheus-rules.yml?raw"),
    },
  ],
};
