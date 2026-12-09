import type { Pattern } from "@/entities/pattern/model/pattern";

export const gustafsonsLawPattern: Pattern = {
  slug: "gustafsons-law",
  name: "Gustafson's Law",
  nameKo: "구스타프슨의 법칙",
  aliases: [
    "scaled speedup",
    "weak scaling",
    "Gustafson-Barsis law",
    "스케일드 속도 향상",
    "약한 확장",
    "구스타프슨 법칙",
  ],
  kind: "law",
  category: "performance-laws",
  summary:
    "프로세서 수에 맞춰 문제 크기를 키우면 직렬 부분 비중이 줄어 속도 향상이 프로세서 수에 거의 비례합니다",
  description:
    "John L. Gustafson이 1988년에 암달의 법칙을 다시 따져 본 식입니다. 암달은 문제 크기를 고정하지만, Gustafson은 기계가 커지면 문제도 커져 실행 시간이 일정하게 유지되는 경우가 많다고 봅니다. N개 실행에서 잰 직렬 비율을 s'라 하면 프로세서 하나로는 s' + (1 - s')N배가 걸리므로, 스케일드 속도 향상은 N + (1 - N)s'인 직선입니다. 직렬 비율을 같은 실행에서 재면 두 법칙은 같은 작업을 같은 답으로 설명합니다. 다른 작업과 함께 쓴 머신 한 대에서 Go fork-join 작업을 고정 크기와 작업자마다 키운 크기로 돌린 로컬 실행 기록을 두 식과 비교합니다.",
  tags: ["Go", "TypeScript", "Kubernetes", "HPC"],
  loadGuide: () => import("@/entities/pattern/catalog/gustafsons-law/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/gustafsons-law/GustafsonsLawStory").then(
      (m) => m.GustafsonsLawStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/gustafsons-law/GustafsonsLawThumbnail").then(
      (m) => m.GustafsonsLawThumbnail,
    ),
  sources: [
    {
      fileName: "speedup.ts",
      role: "TypeScript (Amdahl and scaled speedup, converting s' to one processor; checked against Gustafson's Figure 1 and the recorded runs)",
      language: "typescript",
      load: () => import("@/snippets/gustafsons-law/speedup.ts?raw"),
    },
    {
      fileName: "gustafson.go",
      role: "Go (the same formulas and the speedup of measured runs; the recorded lab computed its predictions with it)",
      language: "go",
      load: () => import("@/snippets/gustafsons-law/gustafson.go?raw"),
    },
    {
      fileName: "job.yaml",
      role: "Kubernetes Indexed Job that grows the work by adding fixed-size shards; checked with kubeconform 0.8.0 against the v1.34.0 schema",
      language: "config",
      load: () => import("@/snippets/gustafsons-law/job.yaml?raw"),
    },
  ],
};
