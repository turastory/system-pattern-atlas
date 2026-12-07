import type { Pattern } from "@/entities/pattern/model/pattern";

export const boundedContextPattern: Pattern = {
  slug: "bounded-context",
  name: "Bounded Context",
  nameKo: "바운디드 컨텍스트",
  aliases: [
    "DDD",
    "domain-driven design",
    "context map",
    "ubiquitous language",
    "shared kernel",
    "anticorruption layer",
    "도메인 주도 설계",
    "컨텍스트 맵",
    "유비쿼터스 언어",
    "공유 커널",
  ],
  kind: "concept",
  category: "architecture",
  summary: "큰 도메인 모델을 경계가 분명한 여러 모델로 나누고 경계 사이 관계를 명시합니다",
  description:
    "DDD 전략 설계의 중심 패턴입니다. 모델마다 적용되는 경계를 명시하고, 보통 한 팀의 하위 시스템과 그 코드, 스키마가 그 경계가 되며, 경계 안에서는 용어를 엄격하게 맞춥니다. 고객 같은 같은 단어도 문맥마다 뜻이 달라질 수 있어, 문맥끼리는 컨텍스트 맵에 그린 명시적 번역으로 데이터를 주고받습니다. 한 문맥의 모델 변경이 그 문맥과 번역 계층 안에 머무는 대신, 필드와 번역 코드가 중복됩니다. 공유 모델과 문맥별 모델에 같은 변경을 하고 TypeScript 컴파일러로 센 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Eric Evans", "Martin Fowler", "Microsoft", "TypeScript", "Go", "ESLint"],
  loadGuide: () => import("@/entities/pattern/catalog/bounded-context/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/bounded-context/BoundedContextStory").then(
      (m) => m.BoundedContextStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/bounded-context/BoundedContextThumbnail").then(
      (m) => m.BoundedContextThumbnail,
    ),
  sources: [
    {
      fileName: "contexts.ts",
      role: "TypeScript (billing and shipping models of the same customer, and the translations from the customers context's event)",
      language: "typescript",
      load: () => import("@/snippets/bounded-context/contexts.ts?raw"),
    },
    {
      fileName: "contexts.go",
      role: "Go (the same two models and translations)",
      language: "go",
      load: () => import("@/snippets/bounded-context/contexts.go?raw"),
    },
    {
      fileName: "boundaries.eslint.ts",
      role: "ESLint flat config with no-restricted-imports rules that keep the contexts apart; run by ESLint 10.15.0 in its test",
      language: "config",
      load: () => import("@/snippets/bounded-context/boundaries.eslint.ts?raw"),
    },
  ],
};
