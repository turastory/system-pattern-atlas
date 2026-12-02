import type { Pattern } from "@/entities/pattern/model/pattern";

export const metastableFailurePattern: Pattern = {
  slug: "metastable-failure",
  name: "Metastable Failure",
  nameKo: "준안정 장애",
  aliases: [
    "metastable state",
    "metastable failure state",
    "준안정 상태",
    "sustaining effect",
    "유지 효과",
    "hidden capacity",
    "CoDel",
    "retry_budget",
  ],
  kind: "failure",
  category: "overload",
  summary: "계기가 사라져도 재시도 같은 되먹임 때문에 과부하 상태가 스스로 유지됩니다",
  description:
    "부하가 숨은 문턱을 넘은 시스템은 평소에는 정상이지만, 짧은 계기 하나로 과부하에 빠진 뒤 스스로 돌아오지 못합니다. 재시도, 비어 있는 캐시, 느린 오류 처리 같은 되먹임이 계기가 사라진 뒤에도 쓸모 있는 처리량(goodput)을 쓸 수 없을 만큼 낮게 묶어 둡니다. 근본 원인은 계기가 아니라 이 유지 효과이고, 빠져나오려면 부하를 크게 줄이거나 정책을 바꾸는 강한 조치가 필요합니다.",
  tags: ["Envoy", "folly", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/metastable-failure/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/metastable-failure/MetastableFailureDemo").then(
      (m) => m.MetastableFailureDemo,
    ),
  loadStory: () =>
    import("@/entities/pattern/catalog/metastable-failure/MetastableFailureStory").then(
      (m) => m.MetastableFailureStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/metastable-failure/MetastableFailureThumbnail").then(
      (m) => m.MetastableFailureThumbnail,
    ),
  sources: [
    {
      fileName: "overload.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/metastable-failure/overload.ts?raw"),
    },
    {
      fileName: "overload.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/metastable-failure/overload.go?raw"),
    },
    {
      fileName: "envoy.yaml",
      role: "Envoy",
      language: "config",
      load: () => import("@/snippets/metastable-failure/envoy.yaml?raw"),
    },
  ],
};
