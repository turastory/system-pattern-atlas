import type { Pattern } from "@/entities/pattern/model/pattern";

export const dependencyInjectionPattern: Pattern = {
  slug: "dependency-injection",
  name: "Dependency Injection",
  nameKo: "의존성 주입",
  aliases: [
    "DI",
    "inversion of control",
    "IoC",
    "constructor injection",
    "composition root",
    "service locator",
    "생성자 주입",
    "제어의 역전",
    "조립 지점",
  ],
  kind: "pattern",
  category: "principles",
  summary: "필요한 의존 객체를 안에서 만들지 않고 밖에서 받습니다",
  description:
    "의존성 주입은 클래스가 저장소, 메일 클라이언트, 시계 같은 의존 객체를 스스로 만들거나 전역에서 꺼내지 않고 생성자 인자로 받게 합니다. 테스트는 가짜와 고정한 시계를 넘겨 DB 없이 돌릴 수 있고, 실제 구현은 조립 지점 한 곳에서 골라 바꿀 때도 한 곳만 고칩니다. NestJS 같은 런타임 DI 컨테이너는 생성 순서를 맞춰 주지만 빠뜨린 의존을 컴파일이 아니라 시작할 때 드러내고, 서비스 로케이터는 의존을 숨겨 그 코드가 실행될 때에야 드러냅니다. TypeScript와 Go로 기록한 로컬 실행을 함께 보여 줍니다.",
  tags: ["TypeScript", "Go", "golangci-lint", "ASP.NET Core", "NestJS", "Wire"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/dependency-injection/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/dependency-injection/DependencyInjectionStory").then(
      (m) => m.DependencyInjectionStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/dependency-injection/DependencyInjectionThumbnail").then(
      (m) => m.DependencyInjectionThumbnail,
    ),
  sources: [
    {
      fileName: "signup.ts",
      role: "TypeScript (constructor injection, implementations and a composition root)",
      language: "typescript",
      load: () => import("@/snippets/dependency-injection/signup.ts?raw"),
    },
    {
      fileName: "signup.go",
      role: "Go (interfaces taken by the constructor, fakes in the test)",
      language: "go",
      load: () => import("@/snippets/dependency-injection/signup.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint forbidigo: no clock, environment or network outside cmd/",
      language: "config",
      load: () => import("@/snippets/dependency-injection/golangci.yml?raw"),
    },
  ],
};
