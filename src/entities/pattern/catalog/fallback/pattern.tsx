import type { Pattern } from "@/entities/pattern/model/pattern";

export const fallbackPattern: Pattern = {
  slug: "fallback",
  name: "Fallback",
  nameKo: "대체 응답",
  aliases: [
    "fallback response",
    "기본값 응답",
    "fallbackMethod",
    "fail silent",
    "stubbed data",
    "Try.recover",
    "withFallback",
    "AddFallback",
    "FallbackAction",
  ],
  kind: "pattern",
  category: "degradation",
  summary: "호출이 실패하면 캐시나 기본값 같은 미리 정한 응답을 돌려줍니다",
  description:
    "원격 호출이 오류, 타임아웃, 열린 회로로 실패하면 예외를 그대로 올리지 않고 미리 정한 값을 돌려줍니다. 고정 기본값, 캐시의 오래된 값, 빈 결과가 흔합니다. 호출 하나의 실패를 무엇으로 바꿀지 정하는 처리이고, 서비스 전체에서 어떤 기능을 줄일지 정하는 단계적 기능 축소와는 다릅니다. 대체 경로가 다른 시스템을 부르면 장애가 그 시스템으로 번질 수 있습니다.",
  tags: ["Resilience4j", "Spring Boot", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/fallback/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/fallback/FallbackStory").then((m) => m.FallbackStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/fallback/FallbackThumbnail").then(
      (m) => m.FallbackThumbnail,
    ),
  sources: [
    {
      fileName: "fallback.ts",
      role: "TypeScript",
      language: "typescript",
      load: () => import("@/snippets/fallback/fallback.ts?raw"),
    },
    {
      fileName: "fallback.go",
      role: "Go",
      language: "go",
      load: () => import("@/snippets/fallback/fallback.go?raw"),
    },
    {
      fileName: "application.yml",
      role: "Resilience4j (Spring Boot)",
      language: "config",
      load: () => import("@/snippets/fallback/application.yml?raw"),
    },
  ],
};
