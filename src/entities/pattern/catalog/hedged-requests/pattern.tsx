import type { Pattern } from "@/entities/pattern/model/pattern";

export const hedgedRequestsPattern: Pattern = {
  slug: "hedged-requests",
  name: "Hedged Requests",
  nameKo: "헤지 요청",
  aliases: [
    "backup requests",
    "백업 요청",
    "request hedging",
    "proactive retry",
    "parallel requests",
    "speculative retry",
    "tied requests",
    "hedgingPolicy",
    "hedgingDelay",
    "hedge_policy",
    "maxExtraLoad",
  ],
  kind: "pattern",
  category: "retry",
  summary: "응답이 늦으면 같은 요청을 다른 복제본에 하나 더 보내 먼저 온 응답을 씁니다",
  description:
    "요청을 한 복제본에 보내고, 정해 둔 시간 안에 응답이 없으면 같은 요청을 다른 복제본에 하나 더 보냅니다. 먼저 온 응답을 쓰고 남은 요청은 취소합니다. 드물게 느린 요청이 전체 지연을 정하는 꼬리 지연을 줄이는 대신 백엔드가 받는 요청이 늘고, 같은 요청이 두 번 실행될 수 있습니다.",
  tags: ["gRPC", "Envoy", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/hedged-requests/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/hedged-requests/HedgedRequestsStory").then(
      (m) => m.HedgedRequestsStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/hedged-requests/HedgedRequestsThumbnail").then(
      (m) => m.HedgedRequestsThumbnail,
    ),
  sources: [
    {
      fileName: "hedge.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/hedged-requests/hedge.ts?raw"),
    },
    {
      fileName: "hedge.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/hedged-requests/hedge.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy",
      language: "config",
      load: () => import("@/snippets/hedged-requests/envoy.yaml?raw"),
    },
  ],
};
