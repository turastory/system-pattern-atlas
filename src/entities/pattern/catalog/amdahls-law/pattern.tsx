import type { Pattern } from "@/entities/pattern/model/pattern";

export const amdahlsLawPattern: Pattern = {
  slug: "amdahls-law",
  name: "Amdahl's Law",
  nameKo: "암달의 법칙",
  aliases: [
    "Amdahl's law",
    "Amdahl's argument",
    "strong scaling",
    "fixed-size speedup",
    "강한 확장",
    "암달 법칙",
  ],
  kind: "law",
  category: "performance-laws",
  summary: "작업량이 고정돼 있으면 병렬화할 수 없는 부분이 전체 속도 향상의 상한을 정합니다",
  description:
    "Gene Amdahl이 1967년 AFIPS 학회에서 편 주장입니다. 순차적인 부분이 병렬 프로세서로 얻을 수 있는 속도를 묶는다는 내용입니다. 흔히 쓰는 식에서 프로세서 하나로 돌린 시간 중 직렬 부분의 몫을 s라 하면, 프로세서 n개의 속도 향상은 1 / (s + (1 - s) / n)이고 1 / s를 넘지 못합니다. 문제 크기가 고정되고 같은 프로세서가 조정 비용 없이 일을 나눈다고 가정하며, Gustafson의 확장 속도 향상은 고정 크기 가정을 버립니다. 직렬 체인 비율을 조절할 수 있는 Go 작업을 go test -bench로 CPU 1개에서 14개까지 재고, 측정한 속도 향상에서 s를 맞춰 암달의 예측과 머신 한 대의 결과를 비교한 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Go", "TypeScript", "Kubernetes", "Parallelism"],
  loadGuide: () => import("@/entities/pattern/catalog/amdahls-law/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/amdahls-law/AmdahlsLawStory").then((m) => m.AmdahlsLawStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/amdahls-law/AmdahlsLawThumbnail").then(
      (m) => m.AmdahlsLawThumbnail,
    ),
  sources: [
    {
      fileName: "amdahl.ts",
      role: "TypeScript (speedup and its limit, fitting s from measured speedups, the fewest processors for a target; the page refits the recorded runs with it)",
      language: "typescript",
      load: () => import("@/snippets/amdahls-law/amdahl.ts?raw"),
    },
    {
      fileName: "amdahl.go",
      role: "Go (the same formulas and a CPU-bound Job with a tunable serial chain; the recorded runs benchmark it with go test -bench -cpu)",
      language: "go",
      load: () => import("@/snippets/amdahls-law/amdahl.go?raw"),
    },
    {
      fileName: "job.yaml",
      role: "Kubernetes Job whose CPU limit sets Go's default GOMAXPROCS; checked with kubeconform 0.8.0 against the v1.34.0 schema",
      language: "config",
      load: () => import("@/snippets/amdahls-law/job.yaml?raw"),
    },
  ],
};
