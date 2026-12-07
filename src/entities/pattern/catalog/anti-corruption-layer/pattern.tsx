import type { Pattern } from "@/entities/pattern/model/pattern";

export const antiCorruptionLayerPattern: Pattern = {
  slug: "anti-corruption-layer",
  name: "Anti-Corruption Layer",
  nameKo: "부패 방지 계층",
  aliases: [
    "ACL",
    "anticorruption layer",
    "translation layer",
    "legacy facade",
    "번역 계층",
    "부패 방지 레이어",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "외부 모델이 내 도메인 모델을 오염시키지 않게 번역 계층을 둡니다",
  description:
    "하위 시스템이 상위 시스템이나 레거시 시스템의 기능을 격리 계층을 거쳐 받습니다. 계층은 상위 시스템의 기존 인터페이스로 말하고, 그 모델을 내 도메인 모델로 번역합니다. 상태 코드, 부동소수 금액, 합쳐진 이름 필드를 호출하는 곳마다 읽지 않고 한곳에서 읽으므로, 레거시 쪽 변경이나 번역 버그를 한 번에 고칩니다. 대신 코드와 호출 지연, 운영할 대상이 늘어납니다. 작은 TypeScript lab에서 같은 레거시 변경을 계층 없이, 그리고 계층을 두고 컴파일러, ESLint, lab 코드로 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Eric Evans", "Microsoft", "AWS", "TypeScript", "Go", "ESLint"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/anti-corruption-layer/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/anti-corruption-layer/AntiCorruptionLayerStory").then(
      (m) => m.AntiCorruptionLayerStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/anti-corruption-layer/AntiCorruptionLayerThumbnail").then(
      (m) => m.AntiCorruptionLayerThumbnail,
    ),
  sources: [
    {
      fileName: "legacyOrders.ts",
      role: "TypeScript (the legacy order record, the service's Order model, and the layer that translates both ways)",
      language: "typescript",
      load: () => import("@/snippets/anti-corruption-layer/legacyOrders.ts?raw"),
    },
    {
      fileName: "acl.go",
      role: "Go (the same translation behind an Orders port, with exact cents from float dollars)",
      language: "go",
      load: () => import("@/snippets/anti-corruption-layer/acl.go?raw"),
    },
    {
      fileName: "legacyBoundary.eslint.ts",
      role: "ESLint flat config with a no-restricted-imports rule that keeps the legacy API behind src/acl; run by ESLint 10.15.0 in its test and on the lab",
      language: "config",
      load: () => import("@/snippets/anti-corruption-layer/legacyBoundary.eslint.ts?raw"),
    },
  ],
};
