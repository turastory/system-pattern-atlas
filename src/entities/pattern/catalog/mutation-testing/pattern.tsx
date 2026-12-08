import type { Pattern } from "@/entities/pattern/model/pattern";

export const mutationTestingPattern: Pattern = {
  slug: "mutation-testing",
  name: "Mutation Testing",
  nameKo: "뮤테이션 테스트",
  aliases: [
    "mutation analysis",
    "mutant",
    "Stryker",
    "StrykerJS",
    "PIT",
    "pitest",
    "mutation score",
    "뮤턴트",
    "변이 테스트",
    "뮤테이션 점수",
  ],
  kind: "concept",
  category: "testing",
  summary: "코드에 작은 결함을 일부러 넣어 테스트가 잡아내는지로 테스트 품질을 잽니다",
  description:
    "코드의 >=를 >로, +를 -로 바꾸는 식으로 작은 변경을 넣은 뮤턴트를 만들고 뮤턴트마다 테스트를 돌립니다. 테스트가 실패하면 뮤턴트가 죽고, 모두 통과하면 살아남으며, 잡은 비율이 뮤테이션 점수입니다. 커버리지가 어떤 코드가 실행됐는지를 말한다면, 뮤테이션 테스트는 테스트가 어떤 결과를 실제로 확인하는지를 보여 줍니다. 원래 코드와 의미가 같은 동치 뮤턴트는 죽일 수 없고, 뮤턴트마다 테스트를 돌리는 비용이 커서 Google은 코드 리뷰의 바뀐 줄만 변이합니다. 만든 TypeScript 장바구니 모듈에 줄 커버리지 100%인 테스트와 보강한 테스트로 StrykerJS를 돌려, 각자 살린 뮤턴트, disable 주석으로 표시한 동치 뮤턴트, 실행 시간과 증분 재사용을 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["StrykerJS", "Vitest", "TypeScript", "Go"],
  loadGuide: () => import("@/entities/pattern/catalog/mutation-testing/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/mutation-testing/MutationTestingStory").then(
      (m) => m.MutationTestingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/mutation-testing/MutationTestingThumbnail").then(
      (m) => m.MutationTestingThumbnail,
    ),
  sources: [
    {
      fileName: "cart.ts",
      role: "TypeScript (the lab's cart module; the strong suite in cart.test.ts kills every mutant but the equivalent one, which a Stryker disable comment marks)",
      language: "typescript",
      load: () => import("@/snippets/mutation-testing/cart.ts?raw"),
    },
    {
      fileName: "cart.go",
      role: "Go (the same rules; cart_test.go checks both sides of every boundary, which is what kills boundary mutants)",
      language: "go",
      load: () => import("@/snippets/mutation-testing/cart.go?raw"),
    },
    {
      fileName: "stryker.config.json",
      role: "StrykerJS config with the vitest runner, incremental mode and thresholds.break 75; the recorded runs used this file with StrykerJS 10.1.1",
      language: "config",
      load: () => import("@/snippets/mutation-testing/stryker.config.json?raw"),
    },
  ],
};
