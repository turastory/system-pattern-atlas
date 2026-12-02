import type { Pattern } from "@/entities/pattern/model/pattern";

export const cascadingFailurePattern: Pattern = {
  slug: "cascading-failure",
  name: "Cascading Failure",
  nameKo: "연쇄 장애",
  aliases: [
    "cascade",
    "domino failure",
    "도미노 장애",
    "장애 전파",
    "crash loop",
    "thread starvation",
    "healthy_panic_threshold",
    "max_requests",
  ],
  kind: "failure",
  category: "overload",
  summary: "한 곳의 장애가 부하와 공유 자원을 타고 이웃 서버와 호출하는 서비스로 번집니다",
  description:
    "한 부분이 실패하면 다른 부분이 실패할 가능성이 커지면서 장애가 시간이 갈수록 커집니다. 서버 하나가 빠지면 그 부하가 남은 서버로 옮겨 가고, 느려진 의존성은 호출하는 쪽의 스레드와 커넥션을 붙잡습니다. 재시도, 비정상 서버 제외와 재시작처럼 평소에는 안정성을 높이는 장치가 장애를 키우기도 합니다.",
  tags: ["Envoy", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/cascading-failure/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/cascading-failure/CascadingFailureDemo").then(
      (m) => m.CascadingFailureDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/cascading-failure/CascadingFailureStory").then(
      (m) => m.CascadingFailureStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/cascading-failure/CascadingFailureThumbnail").then(
      (m) => m.CascadingFailureThumbnail,
    ),
  sources: [
    {
      fileName: "cluster.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/cascading-failure/cluster.ts?raw"),
    },
    {
      fileName: "cluster.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/cascading-failure/cluster.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy",
      language: "config",
      load: () => import("@/snippets/cascading-failure/envoy.yaml?raw"),
    },
  ],
};
