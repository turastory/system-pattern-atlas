import type { Pattern } from "@/entities/pattern/model/pattern";

export const builderPattern: Pattern = {
  slug: "builder",
  name: "Builder",
  nameKo: "빌더",
  aliases: [
    "builder pattern",
    "fluent builder",
    "functional options",
    "options object",
    "빌더 패턴",
    "함수형 옵션",
  ],
  kind: "pattern",
  category: "gof-creational",
  summary: "복잡한 객체를 단계별로 조립합니다",
  description:
    "GoF 생성 패턴입니다. 빌더가 복잡한 객체의 부분을 단계별로 받고 마지막에 완성된 제품을 넘겨, 생성 과정을 표현과 분리합니다. 선택 설정이 많은 객체에서는 기본값에서 시작해 받은 값을 그대로 쓰고, 설정 사이의 조합을 Build에서 한 번 검사합니다. Go에서는 함수형 옵션이, TypeScript에서는 옵션 객체가 같은 일을 자주 맡습니다. 작은 Go와 TypeScript lab에서 생성자 인자, 설정 구조체, 빌더, 함수형 옵션에 설정을 하나 더했을 때 깨진 호출부를 세고, 클라이언트 하나를 만드는 비용을 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "tsc"],
  loadGuide: () => import("@/entities/pattern/catalog/builder/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/builder/BuilderStory").then((m) => m.BuilderStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/builder/BuilderThumbnail").then((m) => m.BuilderThumbnail),
  sources: [
    {
      fileName: "clientOptions.ts",
      role: "TypeScript (an options object with per-key defaults, a combination check and a frozen result)",
      language: "typescript",
      load: () => import("@/snippets/builder/clientOptions.ts?raw"),
    },
    {
      fileName: "builder.go",
      role: "Go (a builder with Build() and functional options for the same client; the test has the benchmark)",
      language: "go",
      load: () => import("@/snippets/builder/builder.go?raw"),
    },
    {
      fileName: "tsconfig.options.json",
      role: "tsconfig with exactOptionalPropertyTypes, which rejects undefined in an optional option; checked with tsc 6.0.3 on the lab",
      language: "config",
      load: () => import("@/snippets/builder/tsconfig.options.json?raw"),
    },
  ],
};
