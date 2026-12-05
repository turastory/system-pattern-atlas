import type { Pattern } from "@/entities/pattern/model/pattern";

export const grayFailurePattern: Pattern = {
  slug: "gray-failure",
  name: "Gray Failure",
  nameKo: "회색 장애",
  aliases: [
    "partial failure",
    "differential observability",
    "차등 관찰 가능성",
    "부분 실패",
    "fail-slow",
    "black hole",
    "outlier detection",
    "이상치 감지",
  ],
  kind: "failure",
  category: "partial",
  summary: "헬스 체크는 통과하지만 실제 사용자 요청은 일부 실패합니다",
  description:
    "죽지 않고 일부만 망가진 부품의 장애입니다. 헬스 체크나 하트비트는 정상으로 보는데 실제 요청은 느리거나 실패하므로, 장애 감지기가 그 호스트를 빼지 않습니다. 빨리 실패하는 호스트는 빠른 호스트로 보여 오히려 요청을 더 받기도 합니다. 실제 요청 경로를 묻는 깊은 헬스 체크, 실제 응답으로 호스트를 빼는 이상치 감지, 사용자 관점의 모니터링으로 관찰 차이를 줄입니다.",
  tags: ["Envoy", "Azure", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/gray-failure/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/gray-failure/GrayFailureStory").then(
      (m) => m.GrayFailureStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/gray-failure/GrayFailureThumbnail").then(
      (m) => m.GrayFailureThumbnail,
    ),
  sources: [
    {
      fileName: "grayFailure.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/gray-failure/grayFailure.ts?raw"),
    },
    {
      fileName: "grayfailure.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/gray-failure/grayfailure.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy config",
      language: "config",
      load: () => import("@/snippets/gray-failure/envoy.yaml?raw"),
    },
  ],
};
