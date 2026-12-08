import type { Pattern } from "@/entities/pattern/model/pattern";

export const testDoublePattern: Pattern = {
  slug: "test-double",
  name: "Test Double",
  nameKo: "테스트 대역",
  aliases: [
    "test double",
    "mock",
    "stub",
    "fake",
    "spy",
    "dummy",
    "mock object",
    "목",
    "스텁",
    "페이크",
    "스파이",
    "더미",
    "목 객체",
  ],
  kind: "concept",
  category: "testing",
  summary: "테스트에서 실제 의존 대신 끼워 넣는 객체로 dummy, stub, spy, mock, fake로 나뉩니다",
  description:
    "테스트를 위해 운영 객체를 바꿔 끼우는 모든 경우를 가리키는 Gerard Meszaros의 총칭입니다. Martin Fowler는 다섯 가지로 정리합니다. 더미는 매개변수 자리를 채우고, 스텁은 정한 답을 돌려주고, 스파이는 호출받은 방식을 기록하는 스텁이고, 목은 받을 호출을 기대로 미리 정해 두고, 페이크는 지름길을 쓴 동작하는 구현입니다. 다섯 가운데 목만 행위 검증을 고집합니다. 만든 Go 지갑 예제에서 손으로 쓴 목, 실제 저장소와 같은 계약 테스트를 통과하는 저장소 팀의 인메모리 페이크, 실제 저장소, mockery로 만든 스텁을 비교해, 없는 계좌에 대한 저장소의 답이 바뀌었을 때 어느 스위트가 잡았는지, 호출 순서만 바꾼 리팩터링에 어느 스위트가 깨졌는지를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["xUnit", "Go", "TypeScript", "Vitest", "mockery"],
  loadGuide: () => import("@/entities/pattern/catalog/test-double/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/test-double/TestDoubleStory").then((m) => m.TestDoubleStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/test-double/TestDoubleThumbnail").then(
      (m) => m.TestDoubleThumbnail,
    ),
  sources: [
    {
      fileName: "wallet.ts",
      role: "TypeScript (a file-backed store and its in-memory fake; Vitest runs the same contract tests on both, then tests the wallet on the fake with vi.fn spies and a stub)",
      language: "typescript",
      load: () => import("@/snippets/test-double/wallet.ts?raw"),
    },
    {
      fileName: "wallet.go",
      role: "Go (FileStore, Fake and CheckStoreContract that both must pass; the tests use a dummy, spies and state verification)",
      language: "go",
      load: () => import("@/snippets/test-double/wallet.go?raw"),
    },
    {
      fileName: "mockery.yml",
      role: "mockery v3 config that generates a matryer-style stub and spy for store.Store; generated with mockery v3.9.2 for every state of the lab and compiled with go vet",
      language: "config",
      load: () => import("@/snippets/test-double/mockery.yml?raw"),
    },
  ],
};
