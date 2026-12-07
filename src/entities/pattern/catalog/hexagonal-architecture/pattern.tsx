import type { Pattern } from "@/entities/pattern/model/pattern";

export const hexagonalArchitecturePattern: Pattern = {
  slug: "hexagonal-architecture",
  name: "Hexagonal Architecture",
  nameKo: "헥사고날 아키텍처",
  aliases: [
    "ports and adapters",
    "ports & adapters",
    "primary adapter",
    "secondary adapter",
    "driving adapter",
    "driven adapter",
    "포트와 어댑터",
    "육각형 아키텍처",
  ],
  kind: "pattern",
  category: "architecture",
  summary: "도메인을 가운데 두고 외부와는 포트와 어댑터로만 만납니다",
  description:
    "Alistair Cockburn이 2005년에 정리한 포트와 어댑터 구조입니다. 애플리케이션은 바깥과 나눌 대화마다 포트(인터페이스)를 선언하고, 기술별 어댑터가 그 포트에 꽂힙니다. HTTP 핸들러, CLI, 테스트가 애플리케이션을 부르고, 애플리케이션은 SQL 저장소, 파일, 메모리 가짜를 부릅니다. 안쪽 코드가 바깥으로 새지 않으므로 DB 없이 도메인을 테스트하고 규칙을 건드리지 않고 저장소를 바꿀 수 있습니다. 대가는 늘어나는 파일과 간접 호출 한 겹입니다.",
  tags: ["Alistair Cockburn", "Netflix", "AWS", "ESLint", "TypeScript", "Go"],
  loadGuide: () =>
    import("@/entities/pattern/catalog/hexagonal-architecture/guide").then((m) => m.guide),
  loadStory: () =>
    import("@/entities/pattern/catalog/hexagonal-architecture/HexagonalArchitectureStory").then(
      (m) => m.HexagonalArchitectureStory,
    ),
  loadThumbnail: () =>
    import("@/entities/pattern/catalog/hexagonal-architecture/HexagonalArchitectureThumbnail").then(
      (m) => m.HexagonalArchitectureThumbnail,
    ),
  sources: [
    {
      fileName: "orders.ts",
      role: "TypeScript (the order use case behind two driven ports, OrderStore and Payments, with in-memory, fake and HTTP adapters and HTTP and CLI driving adapters; the recorded run ran the same placeOrder logic from its lab copy)",
      language: "typescript",
      load: () => import("@/snippets/hexagonal-architecture/orders.ts?raw"),
    },
    {
      fileName: "orders.go",
      role: "Go (the same use case and ports, a memory store, an HTTP payments adapter, and an HTTP handler and CLI that share the use case)",
      language: "go",
      load: () => import("@/snippets/hexagonal-architecture/orders.go?raw"),
    },
    {
      fileName: "hexagon.eslint.ts",
      role: "ESLint flat config: no-restricted-imports keeps database drivers, HTTP libraries and adapters out of the core; checked by running ESLint 10 on files in each folder",
      language: "config",
      load: () => import("@/snippets/hexagonal-architecture/hexagon.eslint.ts?raw"),
    },
  ],
};
