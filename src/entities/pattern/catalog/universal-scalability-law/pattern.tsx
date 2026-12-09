import type { Pattern } from "@/entities/pattern/model/pattern";

export const universalScalabilityLawPattern: Pattern = {
  slug: "universal-scalability-law",
  name: "Universal Scalability Law",
  nameKo: "범용 확장성 법칙",
  aliases: [
    "USL",
    "Gunther's law",
    "contention and coherency",
    "retrograde throughput",
    "건서의 법칙",
    "경합과 일관성 비용",
    "역행 확장",
  ],
  kind: "law",
  category: "performance-laws",
  summary: "경합과 조정 비용 때문에 노드를 늘리면 처리량이 오히려 줄 수 있습니다",
  description:
    "Neil Gunther가 처리량을 동시성 N의 함수로 쓴 모델입니다. C(N) = N / (1 + α(N - 1) + βN(N - 1))에서 α는 공유 자원을 기다리는 경합, β는 데이터를 서로 맞추는 일관성 비용이고, 작업자 쌍마다 생긴다고 봅니다. β가 0이면 암달의 법칙이 되어 처리량이 1/α 아래에서 평평해지고, β가 0보다 크면 sqrt((1 - α)/β)에서 정점을 찍고 줄어듭니다. 계수는 여러 동시성에서 잰 처리량에 회귀로 맞춥니다. 다른 작업과 함께 쓴 머신 한 대에서 Go 벤치마크를 작업자 1에서 10개로 돌려, 나누는 것이 없는 작업, 잠금 하나를 거치는 작업, 잠금 안에서 모든 작업자의 캐시 줄을 건드리는 작업의 USL과 암달 적합, 그 오차를 보여 줍니다.",
  tags: ["Go", "TypeScript", "Kubernetes", "USL"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/universal-scalability-law/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/universal-scalability-law/UniversalScalabilityLawStory").then(
      (m) => m.UniversalScalabilityLawStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/universal-scalability-law/UniversalScalabilityLawThumbnail").then(
      (m) => m.UniversalScalabilityLawThumbnail,
    ),
  sources: [
    {
      fileName: "usl.ts",
      role: "TypeScript (fitting α and β, Amdahl alone, the peak and the mean error; reproduces the recorded fits)",
      language: "typescript",
      load: () => import("@/snippets/universal-scalability-law/usl.ts?raw"),
    },
    {
      fileName: "usl.go",
      role: "Go (the same fit; the recorded lab fitted its benchmark medians with it)",
      language: "go",
      load: () => import("@/snippets/universal-scalability-law/usl.go?raw"),
    },
    {
      fileName: "hpa.yaml",
      role: "Kubernetes HorizontalPodAutoscaler capped below a USL peak (a constructed fit); checked with kubeconform 0.8.0 against the v1.34.0 schema",
      language: "config",
      load: () => import("@/snippets/universal-scalability-law/hpa.yaml?raw"),
    },
  ],
};
