import type { Pattern } from "@/entities/pattern/model/pattern";

export const jitterPattern: Pattern = {
  slug: "jitter",
  name: "Jitter",
  nameKo: "지터",
  aliases: [
    "backoff jitter",
    "full jitter",
    "equal jitter",
    "decorrelated jitter",
    "randomized backoff",
    "무작위 백오프",
    "randomizedWaitFactor",
    "enableRandomizedWait",
  ],
  kind: "pattern",
  category: "retry",
  summary: "재시도 시각에 무작위 값을 섞어 요청이 한 시점에 몰리지 않게 합니다",
  description:
    "재시도 전 대기 시간에 무작위 값을 섞습니다. 같은 순간 실패한 클라이언트가 같은 백오프를 계산하면 같은 시각에 다시 몰리는데, 대기 시간을 흩으면 재시도가 시간에 고르게 퍼집니다. 0부터 상한 사이에서 고르는 full jitter가 대표적이고, 주기 작업과 타이머에도 같은 방법을 씁니다.",
  tags: ["Resilience4j", "Spring Boot", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/jitter/guide").then((m) => m.guide),
  loadPreview: () =>
    import("@/entities/pattern/catalog/jitter/JitterDemo").then((m) => m.JitterDemo),
  loadStory: () =>
    import("@/entities/pattern/catalog/jitter/JitterStory").then((m) => m.JitterStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/jitter/JitterThumbnail").then((m) => m.JitterThumbnail),
  sources: [
    {
      fileName: "jitter.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/jitter/jitter.ts?raw"),
    },
    {
      fileName: "jitter.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/jitter/jitter.go?raw"),
    },
    {
      fileName: "application.yml",
      role: "Resilience4j",
      language: "config",
      load: () => import("@/snippets/jitter/application.yml?raw"),
    },
  ],
};
