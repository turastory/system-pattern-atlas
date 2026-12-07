import type { Pattern } from "@/entities/pattern/model/pattern";

export const singletonPattern: Pattern = {
  slug: "singleton",
  name: "Singleton",
  nameKo: "싱글턴",
  aliases: [
    "single instance",
    "global instance",
    "sync.Once",
    "lazy initialization",
    "지연 초기화",
    "전역 인스턴스",
  ],
  kind: "pattern",
  category: "gof-creational",
  summary: "인스턴스를 하나만 두고 어디서나 같은 것을 씁니다",
  description:
    "GoF 생성 패턴입니다. 클래스의 인스턴스를 하나만 두고 전역 접근 지점을 주며, 보통 처음 쓸 때 만듭니다. Go에서는 sync.OnceValue로 만든 패키지 수준 변수가, TypeScript에서는 모듈 수준 인스턴스가 이 자리를 맡습니다. HTTP 클라이언트처럼 만들기 비싼 객체를 다시 만들지 않게 해 주지만, 의존이 시그니처에 드러나지 않는 전역 상태가 되어 그 상태를 바꾸는 테스트끼리 영향을 줍니다. 작은 Go lab에서 요청마다 만든 클라이언트가 여는 연결을 세고, 동기화 없는 지연 초기화를 race detector로 잡고, 인스턴스를 주입할 때까지 테스트가 실행 순서에 따라 갈리는 로컬 실행 기록을 함께 보여 줍니다.",
  tags: ["GoF", "Go", "TypeScript", "golangci-lint"],
  loadGuide: () => import("@/entities/pattern/catalog/singleton/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/singleton/SingletonStory").then((m) => m.SingletonStory),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/singleton/SingletonThumbnail").then(
      (m) => m.SingletonThumbnail,
    ),
  sources: [
    {
      fileName: "sharedInstance.ts",
      role: "TypeScript (a module-level instance next to an injected one, and lazy async creation that caches the promise)",
      language: "typescript",
      load: () => import("@/snippets/singleton/sharedInstance.ts?raw"),
    },
    {
      fileName: "singleton.go",
      role: "Go (a process-wide store built with sync.OnceValue, and checkout code that takes the store as a field)",
      language: "go",
      load: () => import("@/snippets/singleton/singleton.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint v2 config with gochecknoglobals and gochecknoinits; verified by golangci-lint 2.15.0 on the lab",
      language: "config",
      load: () => import("@/snippets/singleton/golangci.yml?raw"),
    },
  ],
};
