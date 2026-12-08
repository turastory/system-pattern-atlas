import type { Pattern } from "@/entities/pattern/model/pattern";

export const testPyramidPattern: Pattern = {
  slug: "test-pyramid",
  name: "Test Pyramid",
  nameKo: "테스트 피라미드",
  aliases: [
    "testing pyramid",
    "Test Automation Pyramid",
    "ice-cream cone",
    "테스트 자동화 피라미드",
    "아이스크림 콘",
    "단위 테스트",
    "E2E 테스트",
  ],
  kind: "concept",
  category: "testing",
  summary: "빠른 단위 테스트를 많이, 느린 통합과 E2E 테스트를 적게 둡니다",
  description:
    "Mike Cohn으로 알려진 자동 테스트 구성 방식입니다. GUI를 거치는 상위 테스트보다 하위의 단위 테스트를 훨씬 많이 두고, 그 사이에 서비스 계층 테스트를 조금 두며, 위로 갈수록 테스트를 적게 둡니다. 위의 테스트일수록 느리고 깨지기 쉽고 원인 위치를 덜 정확히 가리킵니다. 반대 모양은 아이스크림 콘이라고 부릅니다. 단위 테스트가 내부 구조가 아니라 관찰 가능한 동작을 확인할 때 이 모양이 도움이 됩니다. 만든 Go 체크아웃 서비스를 E2E 위주, 단위 위주, 피라미드의 세 스위트로 테스트해, 스위트마다 테스트 수와 실행 시간, 심은 버그 4개에 실패한 테스트와 그 위치, 동작을 지키는 리팩터링에 깨진 테스트 수를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Go", "TypeScript", "GitHub Actions"],
  loadGuide: () => import("@/entities/pattern/catalog/test-pyramid/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/test-pyramid/TestPyramidStory").then(
      (m) => m.TestPyramidStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/test-pyramid/TestPyramidThumbnail").then(
      (m) => m.TestPyramidThumbnail,
    ),
  sources: [
    {
      fileName: "checkout.ts",
      role: "TypeScript (pricing rules in one function under many unit tests, and one end-to-end test through a real node:http server)",
      language: "typescript",
      load: () => import("@/snippets/test-pyramid/checkout.ts?raw"),
    },
    {
      fileName: "checkout.go",
      role: "Go (the same rules; unit tests call Price, one end-to-end test through httptest skips itself under -short)",
      language: "go",
      load: () => import("@/snippets/test-pyramid/checkout.go?raw"),
    },
    {
      fileName: "pyramid.yml",
      role: "GitHub Actions workflow: a fast unit job first, the end-to-end job after it; checked with actionlint 1.7.7 and its commands run on the Go example",
      language: "config",
      load: () => import("@/snippets/test-pyramid/pyramid.yml?raw"),
    },
  ],
};
