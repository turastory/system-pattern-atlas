import type { Pattern } from "@/entities/pattern/model/pattern";

export const failFastPattern: Pattern = {
  slug: "fail-fast",
  name: "Fail Fast",
  nameKo: "빠른 실패",
  aliases: ["fail-fast", "failing fast", "fail early", "페일 패스트", "빨리 실패하기"],
  kind: "concept",
  category: "principles",
  summary:
    "문제가 생기면 우회하거나 기본값으로 덮지 않고 그 자리에서 눈에 띄게 실패시켜 원인을 빨리 드러냅니다",
  description:
    "Jim Shore가 2004년 IEEE Software에 정리한 설계 원칙입니다. 빠르게 실패하는 프로그램은 문제가 생기면 계속 돌다가 나중에 엉뚱한 곳에서 실패하는 대신, 즉시 눈에 띄게 멈춥니다. 설정은 시작할 때 검사하고, 값은 들어오는 경계에서 어서션으로 확인하고, 오류 메시지는 원인을 적습니다. 대가로 프로그램이 더 자주 멈추므로, 없어도 되는 의존성의 실패는 기록하고 계속 돌게 합니다. 작은 Go lab에서 잘못된 웹훅 URL로 서비스를 검사 없이와 검사하고 띄우고, 잘못된 할인율을 네 층에 흘리고, 버려진 오류를 errcheck로 찾고, 선택 의존성인 지표 exporter를 잠시 닫은 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["Go", "TypeScript", "golangci-lint", "Kubernetes"],
  loadGuide: () => import("@/entities/pattern/catalog/fail-fast/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/fail-fast/FailFastStory").then((m) => m.FailFastStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/fail-fast/FailFastThumbnail").then(
      (m) => m.FailFastThumbnail,
    ),
  sources: [
    {
      fileName: "config.ts",
      role: "TypeScript (loadConfig checks every setting at start-up and throws one ConfigError naming each bad variable; boot returns exit code 1 for process.exitCode instead of calling process.exit)",
      language: "typescript",
      load: () => import("@/snippets/fail-fast/config.ts?raw"),
    },
    {
      fileName: "failfast.go",
      role: "Go (Load checks the webhook URL's scheme and host, which url.Parse doesn't, and joins every problem with errors.Join; NewPricer asserts the discount rate once so Quote can't go negative)",
      language: "go",
      load: () => import("@/snippets/fail-fast/failfast.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint config that runs errcheck with check-blank and check-type-assertions; reported 6 dropped errors where the defaults reported 2 in the recorded run with golangci-lint 2.15.0",
      language: "config",
      load: () => import("@/snippets/fail-fast/golangci.yml?raw"),
    },
  ],
};
