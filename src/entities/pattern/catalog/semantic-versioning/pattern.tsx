import type { Pattern } from "@/entities/pattern/model/pattern";

export const semanticVersioningPattern: Pattern = {
  slug: "semantic-versioning",
  name: "Semantic Versioning",
  nameKo: "유의적 버전",
  aliases: [
    "semver",
    "SemVer",
    "semantic version",
    "caret range",
    "major version suffix",
    "시맨틱 버저닝",
    "캐럿 범위",
    "주 버전",
  ],
  kind: "concept",
  category: "collaboration",
  summary: "MAJOR.MINOR.PATCH로 호환성 변화를 알립니다",
  description:
    "Semantic Versioning 2.0.0 명세의 버전 규칙입니다. 공개 API에 호환되지 않는 변경이 생기면 MAJOR, 호환되는 기능을 더하면 MINOR, 호환되는 버그를 고치면 PATCH를 올립니다. 패키지 관리자는 이 번호를 믿고 범위를 풉니다. npm의 캐럿 범위 ^1.2.0은 2.0.0 미만을 모두 받고, Go는 v2부터 모듈 경로에 주 버전을 넣습니다. 번호는 작성자의 추정이라, 깨지는 변경을 부 버전으로 내면 그 범위를 쓰는 모든 소비자에게 들어갑니다. 만든 라이브러리에서 깨지는 변경을 1.4.0과 2.0.0으로 냈을 때 npm 11과 Go 1.26이 고른 버전, 잠금 파일이 붙잡은 버전, 소비자 코드의 통과 여부를 잰 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["npm", "Go modules", "package-lock.json", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/semantic-versioning/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/semantic-versioning/SemanticVersioningStory").then(
      (m) => m.SemanticVersioningStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/semantic-versioning/SemanticVersioningThumbnail").then(
      (m) => m.SemanticVersioningThumbnail,
    ),
  sources: [
    {
      fileName: "semver.ts",
      role: "TypeScript (precedence, caret and tilde bounds, the version npm picks for a range; the scenes pick versions with it and it agrees with every recorded npm install)",
      language: "typescript",
      load: () => import("@/snippets/semantic-versioning/semver.ts?raw"),
    },
    {
      fileName: "version.go",
      role: "Go (the next version for a change, and the /v2 module path rule the go command enforced in the recorded run)",
      language: "go",
      load: () => import("@/snippets/semantic-versioning/version.go?raw"),
    },
    {
      fileName: "shop.package.json",
      role: "The consumer's package.json with caret ranges; the recorded run installed it with npm 11.19.0 against each set of published versions",
      language: "config",
      load: () => import("@/snippets/semantic-versioning/shop.package.json?raw"),
    },
  ],
};
