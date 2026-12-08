import type { Pattern } from "@/entities/pattern/model/pattern";

export const propertyBasedTestingPattern: Pattern = {
  slug: "property-based-testing",
  name: "Property-Based Testing",
  nameKo: "속성 기반 테스트",
  aliases: [
    "QuickCheck",
    "fast-check",
    "Hypothesis",
    "property testing",
    "PBT",
    "generative testing",
    "속성 테스트",
    "프로퍼티 기반 테스트",
  ],
  kind: "concept",
  category: "testing",
  summary: "예시 대신 성질을 적고 무작위 입력으로 반례를 찾습니다",
  description:
    "코드가 모든 입력에 지켜야 할 규칙, 예를 들어 왕복이나 불변식을 적고 많은 생성 입력으로 확인하는 테스트 방식입니다. Koen Claessen과 John Hughes의 Haskell 도구 QuickCheck(2000)에서 시작했고, Hypothesis, fast-check, Go의 testing/quick과 rapid가 같은 방식을 따릅니다. 속성이 깨지면 도구가 반례를 보여 줍니다. fast-check, Hypothesis, rapid는 그 반례를 작게 줄이고, Go testing/quick은 줄이지 않습니다. 효과는 생성기에 달려 있어서 버그가 있는 입력이 나와야 합니다. 실패는 시드에 따라 달라지므로 다시 만들려면 시드를 남겨야 합니다. 경계 버그를 넣은 run-length 디코더와 센트 나누기로 돌린 로컬 실행 기록에서, 예시 테스트가 통과하는 모습, 100개 시드에서 버그를 놓치거나 찾는 생성기, 10글자까지 줄어드는 반례, 보고된 시드로 다시 실행하는 모습을 함께 보여 줍니다.",
  tags: ["fast-check", "testing/quick", "rapid", "TypeScript", "Go", "GitHub Actions"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/property-based-testing/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/property-based-testing/PropertyBasedTestingStory").then(
      (m) => m.PropertyBasedTestingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/property-based-testing/PropertyBasedTestingThumbnail").then(
      (m) => m.PropertyBasedTestingThumbnail,
    ),
  sources: [
    {
      fileName: "rle.ts",
      role: "TypeScript (run-length encode/decode with multi-digit counts and a cents split, plus the roundtrip and invariant predicates and the fromRuns generator recipe; the recorded fast-check 4.11.0 runs in vitest checked this file with 100 seeds and found no failure)",
      language: "typescript",
      load: () => import("@/snippets/property-based-testing/rle.ts?raw"),
    },
    {
      fileName: "rle.go",
      role: "Go (the same functions; rle_test.go checks the roundtrip and the split with testing/quick, a Generate method that builds texts from runs, a logged QUICK_SEED, and the shrunk counterexamples kept as examples)",
      language: "go",
      load: () => import("@/snippets/property-based-testing/rle.go?raw"),
    },
    {
      fileName: "property-tests.yml",
      role: "GitHub Actions workflow: pull requests on the pinned seed and 100 cases, a nightly run with 10,000 cases on a new logged seed that a manual run can replay; actionlint v1.7.12, run as a library in go test, reported no findings. Not run on GitHub",
      language: "config",
      load: () => import("@/snippets/property-based-testing/property-tests.yml?raw"),
    },
  ],
};
