import type { Pattern } from "@/entities/pattern/model/pattern";

export const loadSheddingPattern: Pattern = {
  slug: "load-shedding",
  name: "Load Shedding",
  nameKo: "부하 차단",
  aliases: [
    "load shedding",
    "요청 버리기",
    "부하 제한",
    "overload protection",
    "adaptive concurrency",
    "adaptive_concurrency",
    "concurrency limit",
    "goodput",
    "CoDel",
    "LIFO",
    "503",
  ],
  kind: "pattern",
  category: "flow-control",
  summary: "처리 한도를 넘는 요청을 일찍 거절해 받은 요청의 응답 시간을 지킵니다",
  description:
    "서버가 처리할 수 있는 양을 넘는 요청을 일을 시작하기 전에 거절합니다. 거절된 요청은 503 같은 빠른 오류를 받고, 받은 요청은 평소 지연 안에서 끝납니다. 한도는 동시 처리 수, 큐 길이, 큐에서 기다린 시간으로 정하고, 덜 중요한 요청부터 버리기도 합니다.",
  tags: ["Envoy", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/load-shedding/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/load-shedding/LoadSheddingDemo").then(
      (m) => m.LoadSheddingDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/load-shedding/LoadSheddingStory").then(
      (m) => m.LoadSheddingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/load-shedding/LoadSheddingThumbnail").then(
      (m) => m.LoadSheddingThumbnail,
    ),
  sources: [
    {
      fileName: "loadShedding.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/load-shedding/loadShedding.ts?raw"),
    },
    {
      fileName: "loadshedding.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/load-shedding/loadshedding.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy adaptive_concurrency",
      language: "config",
      load: () => import("@/snippets/load-shedding/envoy.yaml?raw"),
    },
  ],
};
