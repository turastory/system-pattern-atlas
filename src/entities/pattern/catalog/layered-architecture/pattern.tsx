import type { Pattern } from "@/entities/pattern/model/pattern";

export const layeredArchitecturePattern: Pattern = {
  slug: "layered-architecture",
  name: "Layered Architecture",
  nameKo: "계층형 아키텍처",
  aliases: [
    "n-tier",
    "n-layer",
    "closed layers",
    "open layers",
    "three-layer architecture",
    "레이어드 아키텍처",
    "3계층 구조",
    "닫힌 계층",
    "열린 계층",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "표현, 도메인, 데이터 접근을 층으로 나누고 위에서 아래로만 의존합니다",
  description:
    "계층형 아키텍처는 코드를 표현, 비즈니스 로직, 데이터 접근으로 나누고 위 층이 아래 층만 부르게 합니다. 규칙을 비즈니스 계층 한 곳에 두면 모든 진입점이 같은 규칙을 쓰고, 계층마다 한 번에 생각할 범위가 작아집니다. 닫힌 계층에서는 모든 요청이 모든 계층을 지나 넘기기만 하는 메서드가 쌓이고, 열린 계층에서는 단순한 요청이 계층을 건너뛰는 대신 표현이 데이터 접근에 묶입니다. 새 필드 하나는 여전히 계층마다 파일을 고치게 하고, 아래 계층이 위 계층을 import해도 순환이 생기지 않으면 컴파일러는 막지 않아 ESLint no-restricted-imports나 depguard 같은 린터로 규칙을 검사합니다. TypeScript와 Go로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["TypeScript", "Go", "ESLint", "depguard", "ASP.NET Core", "Android"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/layered-architecture/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/layered-architecture/LayeredArchitectureStory").then(
      (m) => m.LayeredArchitectureStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/layered-architecture/LayeredArchitectureThumbnail").then(
      (m) => m.LayeredArchitectureThumbnail,
    ),
  sources: [
    {
      fileName: "members.ts",
      role: "TypeScript (three layers of a member API and the import rule, closed or open)",
      language: "typescript",
      load: () => import("@/snippets/layered-architecture/members.ts?raw"),
    },
    {
      fileName: "members.go",
      role: "Go (the same three layers behind a net/http handler)",
      language: "go",
      load: () => import("@/snippets/layered-architecture/members.go?raw"),
    },
    {
      fileName: "layers.eslint.ts",
      role: "ESLint no-restricted-imports: closed and open layer rules",
      language: "config",
      load: () => import("@/snippets/layered-architecture/layers.eslint.ts?raw"),
    },
  ],
};
