import type { Pattern } from "@/entities/pattern/model/pattern";

export const testDrivenDevelopmentPattern: Pattern = {
  slug: "test-driven-development",
  name: "Test-Driven Development",
  nameKo: "테스트 주도 개발",
  aliases: [
    "TDD",
    "red-green-refactor",
    "test-first",
    "Canon TDD",
    "테스트 우선 개발",
    "레드 그린 리팩터",
  ],
  kind: "practice",
  category: "testing",
  summary: "실패하는 테스트를 먼저 쓰고 통과시킨 뒤 리팩터링하기를 작게 반복합니다",
  description:
    "테스트를 써서 개발을 이끄는 기법입니다. 다음 기능의 테스트를 쓰고, 그 테스트가 통과할 때까지 코드를 쓰고, 새 코드와 기존 코드를 리팩터링하기를 반복합니다. Kent Beck이 1990년대 후반 익스트림 프로그래밍의 일부로 발전시켰고, 다룰 시나리오의 테스트 목록을 먼저 적는 데서 시작합니다. 가장 뚜렷한 이득은 이후의 리팩터링을 지켜 주는 자체 테스트 코드입니다. 만든 볼링 카타로 사이클의 커밋마다 테스트 결과를 기록하고, 나중의 리팩터링에서 테스트 하나가 잡은 실수, 버그 없이 깨진 헬퍼 테스트, 분기를 모두 지나고도 손으로 만든 변이 8개 중 2개가 살아남은 결과를 로컬 실행 기록으로 보여 줍니다.",
  tags: ["XP", "Vitest", "TypeScript", "Go", "coverage"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/test-driven-development/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/test-driven-development/TestDrivenDevelopmentStory").then(
      (m) => m.TestDrivenDevelopmentStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/test-driven-development/TestDrivenDevelopmentThumbnail").then(
      (m) => m.TestDrivenDevelopmentThumbnail,
    ),
  sources: [
    {
      fileName: "bowling.ts",
      role: "TypeScript (the kata's final code, byte for byte the last commit of the recorded run; bowling.test.ts holds the 7 behaviour tests it grew one failing test at a time)",
      language: "typescript",
      load: () => import("@/snippets/test-driven-development/bowling.ts?raw"),
    },
    {
      fileName: "bowling.go",
      role: "Go (the same score with an error instead of an exception; the test runs the same cases through Score only)",
      language: "go",
      load: () => import("@/snippets/test-driven-development/bowling.go?raw"),
    },
    {
      fileName: "vitest.config.ts",
      role: "Vitest config for the test-driven loop with v8 coverage and no threshold; the recorded run used it after every commit (Vitest 5.1.1)",
      language: "config",
      load: () => import("@/snippets/test-driven-development/vitest.config.ts?raw"),
    },
  ],
};
