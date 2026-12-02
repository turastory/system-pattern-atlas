import type { Pattern } from "@/entities/pattern/model/pattern";

export const retryStormPattern: Pattern = {
  slug: "retry-storm",
  name: "Retry Storm",
  nameKo: "재시도 폭주",
  aliases: [
    "retry amplification",
    "retry explosion",
    "재시도 증폭",
    "retryThrottling",
    "retry budget",
  ],
  kind: "failure",
  category: "overload",
  summary:
    "많은 클라이언트와 여러 층이 실패한 요청을 함께 재시도해, 장애 중인 서버의 부하가 배로 불어납니다",
  description:
    "서버가 느려지거나 실패하면 클라이언트는 재시도합니다. 클라이언트가 많거나 여러 층이 저마다 재시도하면, 장애로 처리량이 줄어든 바로 그때 서버에 오는 요청이 몇 배로 늘어납니다. 층마다 3번 시도하는 3층 구조에서는 사용자 요청 하나가 맨 아래에서 최대 27번 시도가 됩니다. 늘어난 부하는 원인이 사라진 뒤에도 서버를 과부하에 묶어 둘 수 있습니다.",
  tags: ["gRPC", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/retry-storm/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/retry-storm/RetryStormDemo").then((m) => m.RetryStormDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/retry-storm/RetryStormStory").then((m) => m.RetryStormStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/retry-storm/RetryStormThumbnail").then(
      (m) => m.RetryStormThumbnail,
    ),
  sources: [
    {
      fileName: "retry.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/retry-storm/retry.ts?raw"),
    },
    {
      fileName: "retry.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/retry-storm/retry.go?raw"),
    },
    {
      fileName: "service-config.json",
      role: "gRPC service config",
      language: "config",
      load: () => import("@/snippets/retry-storm/service-config.json?raw"),
    },
  ],
};
