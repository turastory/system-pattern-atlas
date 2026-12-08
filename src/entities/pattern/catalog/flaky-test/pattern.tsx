import type { Pattern } from "@/entities/pattern/model/pattern";

export const flakyTestPattern: Pattern = {
  slug: "flaky-test",
  name: "Flaky Test",
  nameKo: "불안정한 테스트",
  aliases: [
    "flakiness",
    "non-deterministic test",
    "flakey test",
    "intermittent test failure",
    "test order dependency",
    "플래키 테스트",
    "간헐적 실패",
    "순서 의존 테스트",
  ],
  kind: "failure",
  category: "testing",
  summary: "코드가 바뀌지 않았는데 같은 테스트가 통과와 실패를 오갑니다",
  description:
    "Google은 같은 코드에서 통과와 실패를 모두 보이는 테스트 결과를 flaky라고 정의하고, 테스트 실행의 약 1.5%와 테스트의 약 16%가 불안정하다고 보고합니다. Luo 등은 비동기 작업 대기, 동시성, 공유 상태를 통한 순서 의존을 가장 흔한 원인으로 꼽습니다. 재실행과 재시도는 빌드를 초록으로 유지하지만 실제 실패를 가리고, 격리는 테스트를 중요 경로에서 빼지만 실제 경쟁 조건을 가릴 수 있고, 원인을 고치면 테스트가 다시 결정적이 됩니다. 만든 vitest와 Go lab에서 종류별 불안정한 테스트를 같은 코드로 200번씩 고치기 전과 후에 돌리고, off-by-one 버그가 있는 테스트가 retry: 2로 매번 통과하는 모습을 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Vitest", "Go", "TypeScript", "GitHub Actions"],
  loadGuide: () => import("@/entities/pattern/catalog/flaky-test/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/flaky-test/FlakyTestStory").then((m) => m.FlakyTestStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/flaky-test/FlakyTestThumbnail").then(
      (m) => m.FlakyTestThumbnail,
    ),
  sources: [
    {
      fileName: "pickReplica.ts",
      role: "TypeScript (the random source is a parameter, so the test pins both ends of [0, 1) and a seeded generator instead of retrying a random draw)",
      language: "typescript",
      load: () => import("@/snippets/flaky-test/pickReplica.ts?raw"),
    },
    {
      fileName: "registry.go",
      role: "Go (each test builds its own Registry and waits on a Finished channel instead of sleeping; run with -race -count=10 -shuffle=on -cpu 1,2,4)",
      language: "go",
      load: () => import("@/snippets/flaky-test/registry.go?raw"),
    },
    {
      fileName: "flake-check.yml",
      role: "GitHub Actions workflow that repeats Go and vitest tests in shuffled order with no retries; checked with actionlint 1.7.7",
      language: "config",
      load: () => import("@/snippets/flaky-test/flake-check.yml?raw"),
    },
  ],
};
