import type { Pattern } from "@/entities/pattern/model/pattern";

export const cleanArchitecturePattern: Pattern = {
  slug: "clean-architecture",
  name: "Clean Architecture",
  nameKo: "클린 아키텍처",
  aliases: [
    "onion architecture",
    "dependency rule",
    "use case interactor",
    "의존 규칙",
    "어니언 아키텍처",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "도메인을 안쪽 원에 두고 소스 의존은 바깥에서 안쪽으로만 향하게 합니다",
  description:
    "업무 규칙을 가운데 둔 동심원 구조입니다. Robert C. Martin이 2012년에 정리했고, 엔티티, 유스케이스, 인터페이스 어댑터, 프레임워크와 드라이버 순서로 원을 둡니다. 소스 코드 의존은 안쪽으로만 향해야 한다는 의존 규칙을 지킵니다. 호출이 바깥으로 나가야 하면 안쪽이 인터페이스를 선언하고 바깥이 구현합니다. 원을 넘는 데이터는 엔티티나 DB 행이 아니라 단순한 구조체입니다. depguard 같은 린터로 규칙을 강제할 수 있고, 대가는 경계마다 늘어나는 타입과 매퍼입니다.",
  tags: ["Robert C. Martin", "Microsoft", "golangci-lint", "depguard", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/clean-architecture/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/clean-architecture/CleanArchitectureStory").then(
      (m) => m.CleanArchitectureStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/clean-architecture/CleanArchitectureThumbnail").then(
      (m) => m.CleanArchitectureThumbnail,
    ),
  sources: [
    {
      fileName: "createTask.ts",
      role: "TypeScript (one create-task flow in the four circles: entity, use case with its gateway and output ports, controller, presenter and row gateway, and a fetch-style handler)",
      language: "typescript",
      load: () => import("@/snippets/clean-architecture/createTask.ts?raw"),
    },
    {
      fileName: "tasks.go",
      role: "Go (the same flow in one package, sections marked by circle; the recorded run keeps each circle in its own package)",
      language: "go",
      load: () => import("@/snippets/clean-architecture/tasks.go?raw"),
    },
    {
      fileName: "golangci.yml",
      role: "golangci-lint v2 config: depguard rules that let each circle import only circles inside it; the recorded run used it as the lab's .golangci.yml with golangci-lint 2.15.0 (config verify, 0 issues, two violations caught)",
      language: "config",
      load: () => import("@/snippets/clean-architecture/golangci.yml?raw"),
    },
  ],
};
