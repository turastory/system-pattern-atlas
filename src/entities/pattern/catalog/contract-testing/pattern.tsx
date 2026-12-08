import type { Pattern } from "@/entities/pattern/model/pattern";

export const contractTestingPattern: Pattern = {
  slug: "contract-testing",
  name: "Contract Testing",
  nameKo: "계약 테스트",
  aliases: [
    "consumer-driven contracts",
    "CDC",
    "Pact",
    "provider verification",
    "소비자 주도 계약",
    "제공자 검증",
  ],
  kind: "pattern",
  category: "testing",
  summary: "서비스 사이 요청과 응답 약속을 각자 테스트로 확인합니다",
  description:
    "따로 배포하는 두 서비스가 함께 띄우지 않고도 계속 맞물리는지 확인하는 방법입니다. Martin Fowler의 계약 테스트는 테스트 대역이 실제 서비스와 같은 답을 주는지 확인합니다. Ian Robinson의 소비자 주도 계약에서는 소비자가 실제로 쓰는 요청과 응답을 테스트로 적고, 제공자가 그 테스트를 자기 빌드에서 돌려 깨는 변경을 배포 전에 잡습니다. Pact는 이를 코드로 합니다. 소비자 테스트가 pact 파일을 쓰고 제공자가 그 파일을 검증합니다. 계약은 소비자가 적은 상호작용만 덮고, 파일을 팀 사이에 나눠야 합니다. 작은 TypeScript 소비자와 제공자에 Pact JS를 돌린 로컬 실행 기록에서, 이름을 바꾼 필드가 두 팀의 자체 테스트를 통과하고 제공자 검증에서 실패하는 모습과, 계약에 빠진 호출이 깨져도 드러나지 않는 모습을 함께 보여 줍니다.",
  tags: ["Pact", "TypeScript", "Go", "Node.js"],
  loadGuide: () => import("@/entities/pattern/catalog/contract-testing/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/contract-testing/ContractTestingStory").then(
      (m) => m.ContractTestingStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/contract-testing/ContractTestingThumbnail").then(
      (m) => m.ContractTestingThumbnail,
    ),
  sources: [
    {
      fileName: "orderClient.ts",
      role: "TypeScript (order-web's client reads only id, totalCents and currency; stubFromPact answers from the pact file and returns 501 for calls it doesn't record; the recorded runs used this client as the consumer)",
      language: "typescript",
      load: () => import("@/snippets/contract-testing/orderClient.ts?raw"),
    },
    {
      fileName: "verify.go",
      role: "Go (the provider's handler and ReplayPact, a small stand-in for Pact's verifier that replays the pact file with httptest and reports missing keys and type changes; the recorded runs used Pact's own verifier)",
      language: "go",
      load: () => import("@/snippets/contract-testing/verify.go?raw"),
    },
    {
      fileName: "order-web-order-api.json",
      role: "The pact file order-web's Pact test wrote in the recorded run (Pact specification 4.0, @pact-foundation/pact 17.1.4): one interaction, three fields with type and integer matching rules. Pact's verifier failed it against the release that renamed totalCents",
      language: "config",
      load: () => import("@/snippets/contract-testing/order-web-order-api.json?raw"),
    },
  ],
};
